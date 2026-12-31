#Requires -Version 5.1
[CmdletBinding()]
param([Parameter(Mandatory)][ValidateSet('Bootstrap','Status','Publish','Verify')][string]$Action,[switch]$LocalOnly)
$ErrorActionPreference='Stop'
$base='https://game.3feather.cn/ops/game-release'
$container='FightGame-production-v1'
$repo=Split-Path (Split-Path $PSScriptRoot)
$utf8=[Text.UTF8Encoding]::new($false)
function Status {Invoke-RestMethod $base -TimeoutSec 12 -MaximumRedirection 0}
if($Action -eq 'Status'){Status;return}
function Git-Value {
    $result=git @args
    if($LASTEXITCODE){throw 'Git command failed'}
    return $result
}
function Confirm-Head {
    Git-Value fetch origin main
    if($LocalOnly){
        if($Action -eq 'Bootstrap'){throw 'Bootstrap requires synchronized main'}
        Git-Value merge-base --is-ancestor origin/main $rev
    }elseif((Git-Value rev-parse origin/main) -ne $rev){throw 'Use a synchronized main'}
    if((Git-Value branch --show-current) -ne 'main' -or (Git-Value rev-parse HEAD) -ne $rev -or
       (Git-Value status --porcelain --untracked-files=no)){
        throw 'Use a clean, synchronized main'
    }
}
function Url64($bytes){[Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')}
function Source64($file){[Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $repo $file)))}
Push-Location $repo
try{
    $rev=Git-Value rev-parse HEAD
    Confirm-Head
    if(![Security.Cryptography.CngKey]::Exists($container)){
        if($Action -ne 'Bootstrap'){throw 'Deployment key not found on this Windows account'}
        $opts=[Security.Cryptography.CngKeyCreationParameters]::new()
        $opts.KeyUsage=[Security.Cryptography.CngKeyUsages]::Signing
        $opts.ExportPolicy=[Security.Cryptography.CngExportPolicies]::None
        $opts.Parameters.Add([Security.Cryptography.CngProperty]::new('Length',[BitConverter]::GetBytes([int]3072),0))
        $key=[Security.Cryptography.CngKey]::Create([Security.Cryptography.CngAlgorithm]::Rsa,$container,$opts)
    }else{$key=[Security.Cryptography.CngKey]::Open($container)}
    $rsa=[Security.Cryptography.RSACng]::new($key)
    if($rsa.KeySize -ne 3072 -or [int]$key.ExportPolicy -ne 0){throw 'Unexpected signing key'}
    if($Action -eq 'Bootstrap'){
        $p=$rsa.ExportParameters($false)
        $xml='<RSAKeyValue><Modulus>'+[Convert]::ToBase64String($p.Modulus)+'</Modulus><Exponent>'+[Convert]::ToBase64String($p.Exponent)+'</Exponent></RSAKeyValue>'
        $jwk=@{kty='RSA';n=(Url64 $p.Modulus);e=(Url64 $p.Exponent)}|ConvertTo-Json -Compress
        $data=[IO.File]::ReadAllText("$PSScriptRoot\install.template.ps1")
        $expected=@{}
        foreach($file in 'Play.html','server/cloud.js','server/league.js','server/schema.sql','mini/duel.js'){
            $expected[$file]=(Get-FileHash -LiteralPath (Join-Path $repo $file)).Hash
        }
        $data=$data.Replace('__HASHES__',($expected|ConvertTo-Json -Compress))
        $data=$data.Replace('__XML__',$xml).Replace('__JWK__',$jwk).Replace('__REV__',$rev)
        $data=$data.Replace('__WORKER__',(Source64 'tools/deploy/worker.ps1')).Replace('__GATEWAY__',(Source64 'tools/deploy/gateway.cjs')).Replace('__INDEX__',(Source64 'server/index.js'))
        $path=Join-Path $repo ("work\Install-FightGame-"+$rev.Substring(0,10)+'.ps1')
        [IO.Directory]::CreateDirectory((Split-Path $path))|Out-Null
        [IO.File]::WriteAllText($path,$data,$utf8)
        Write-Host $path
        Write-Host (Get-FileHash -LiteralPath $path).Hash
        return
    }
    $before=Status
    if($before.phase -notin 'ready','rolled-back','busy','rejected' -or $before.busy -or $before.pending){throw 'Service busy or not ready'}
    if($before.current -notmatch '^[a-f0-9]{40}$'){throw 'Unexpected server revision'}
    if($Action -eq 'Verify'){
        if($before.current -ne $rev){throw 'Verification requires the installed revision'}
    }elseif($before.current -eq $rev){Write-Host "Already running $rev";return}
    Git-Value merge-base --is-ancestor $before.current $rev
    $changes=Git-Value diff --name-only $before.current $rev -- server
    if($changes|Where-Object {$_ -notin 'server/index.js','server/cloud.js','server/league.js','server/README.md','server/test.js','server/cloud.test.js'}){
        throw 'Server layout, dependencies or database changed. Review before deploying.'
    }
    & .\dev.cmd test
    if($LASTEXITCODE){throw 'Tests failed'}
    node --test tools/deploy/gateway.test.js
    if($LASTEXITCODE){throw 'Gateway tests failed'}
    & powershell.exe -NoProfile -NonInteractive -File tools/deploy/test.ps1
    if($LASTEXITCODE){throw 'Worker tests failed'}
    node tools/windows-release.js
    if($LASTEXITCODE){throw 'Packaging failed'}
    Confirm-Head
    $id=$rev.Substring(0,10)
    $zip=Join-Path $repo "work\release-$id\FightGame-$id.zip"
    $at=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $digest=(Get-FileHash -LiteralPath $zip).Hash.ToLowerInvariant()
    $msg="FG1.$at.$rev.$digest"
    $sig=$rsa.SignData($utf8.GetBytes($msg),[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $headers=@{'X-FightGame-Release'="$msg."+[Convert]::ToBase64String($sig)}
    $queued=Invoke-RestMethod $base -Method Post -InFile $zip -Headers $headers -ContentType 'application/zip' -MaximumRedirection 0 -TimeoutSec 120
    if($queued.at -ne $at){throw 'Request not acknowledged'}
    $deadline=[DateTime]::UtcNow.AddMinutes(4)
    while([DateTime]::UtcNow -lt $deadline){
        Start-Sleep -Seconds 5
        try{$s=Status}catch{continue}
        if($s.at -lt $at -or $s.phase -eq 'draining'){continue}
        if($s.at -ne $at -or $s.phase -ne 'ready' -or $s.current -ne $rev){throw "Update did not complete: $($s.phase)"}
        if((Invoke-RestMethod 'https://game.3feather.cn/health' -TimeoutSec 10) -ne 'hotpot-v1'){throw 'Public health check failed'}
        Write-Host "Active: $rev"
        return
    }
    throw 'No final status. Check Status before retrying.'
}finally{
    if($rsa){$rsa.Dispose()}
    if($key){$key.Dispose()}
    Pop-Location
}
