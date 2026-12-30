#Requires -Version 5.1
# This file runs from an administrator-owned directory. Never launch code from the inbox.
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$app='C:\FightGameCloud'
$task='\FightGameAPI'
$statePath=Join-Path $root 'state.json'
$inbox=Join-Path $root 'inbox\request.bin'
$vault=Join-Path $root 'private'
$names=@('Play.html','mini/duel.js','server/index.js','server/cloud.js','server/league.js','server/schema.sql')
function NowMs { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Save-State($phase,$at,$current,$target){
    $s=@{phase=$phase;at=$at;current=$current;target=$target;changed=(NowMs)}
    $tmp="$statePath.tmp"
    [IO.File]::WriteAllText($tmp,($s|ConvertTo-Json -Compress),[Text.Encoding]::ASCII)
    if([IO.File]::Exists($statePath)){[IO.File]::Replace($tmp,$statePath,"$vault\state.old")}
    else{[IO.File]::Move($tmp,$statePath)}
}
function Api-Task($verb){
    & "$env:SystemRoot\System32\schtasks.exe" $verb /TN $task | Out-Null
    if($LASTEXITCODE){throw "API task $verb failed"}
}
function Check-Identity {
    $service=New-Object -ComObject Schedule.Service
    $service.Connect()
    $account=$service.GetFolder('\').GetTask('FightGameAPI').Definition.Principal.UserId
    if($account -notin 'S-1-5-19','LOCAL SERVICE','NT AUTHORITY\LOCAL SERVICE','LOCALService','NT AUTHORITY\LocalService'){
        throw 'Unexpected API task identity'
    }
}
function Healthy {
    try{return (Invoke-RestMethod 'http://127.0.0.1:8787/health' -TimeoutSec 2) -eq 'hotpot-v1'}
    catch{return $false}
}
function Check-Api {
    foreach($route in 'login','wx-login'){
        $ok=$false
        try{Invoke-RestMethod "http://127.0.0.1:8787/cloud/$route" -Method Post -ContentType 'application/json' -Body '{}' -TimeoutSec 3 | Out-Null}
        catch{$ok=$_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 400}
        if(!$ok){throw "Login route failed: $route"}
    }
}
function Get-Release { Invoke-RestMethod 'http://127.0.0.1:8787/ops/game-release' -TimeoutSec 3 }
function Stop-Api {
    Api-Task '/End'
    for($n=0;$n -lt 20;$n++){
        Start-Sleep -Milliseconds 500
        if(!(Healthy)){return}
    }
    throw 'API did not stop'
}
function Start-Api {
    Api-Task '/Run'
    for($n=0;$n -lt 25;$n++){
        Start-Sleep -Seconds 1
        if(Healthy){Check-Api;return}
    }
    throw 'API did not start'
}
function Check-Path($path){
    if([IO.File]::GetAttributes($path) -band [IO.FileAttributes]::ReparsePoint){throw 'Unexpected filesystem link'}
}
function Check-App {
    foreach($name in @('','mini','server')+$names){Check-Path (Join-Path $app $name)}
}
function Copy-Code($from,$to){
    foreach($name in $names){
        $src=Join-Path $from $name
        $dest=Join-Path $to $name
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest)) | Out-Null
        [IO.File]::Copy($src,$dest,$true)
        if((Get-FileHash -LiteralPath $src).Hash -ne (Get-FileHash -LiteralPath $dest).Hash){throw 'File verification failed'}
    }
}
function Read-Package($last){
    if(![IO.File]::Exists($inbox)){return}
    Check-Path (Split-Path $inbox)
    Check-Path $inbox
    $stream=[IO.File]::OpenRead($inbox)
    try{
        if($stream.Length -le 638 -or $stream.Length -gt 16MB+640){return}
        $reader=[IO.BinaryReader]::new($stream)
        $line=[Text.Encoding]::ASCII.GetString($reader.ReadBytes(637))
        if($line -cnotmatch '^(FG1\.(\d{13})\.([0-9a-f]{40})\.([0-9a-f]{64}))\.([a-zA-Z0-9+/]{512})\n\z'){return}
        $at=[long]$Matches[2]
        if($at -le $last -or [Math]::Abs((NowMs)-$at) -gt 300000){return}
        $target=$Matches[3];$digest=$Matches[4]
        $msg=[Text.Encoding]::ASCII.GetBytes($Matches[1])
        $sig=[Convert]::FromBase64String($Matches[5])
        $rsa=[Security.Cryptography.RSA]::Create()
        try{
            $rsa.FromXmlString([IO.File]::ReadAllText("$root\public.xml"))
            if(!$rsa.VerifyData($msg,$sig,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)){return}
        }finally{$rsa.Dispose()}
        $bytes=$reader.ReadBytes(16MB)
        $hash=[Security.Cryptography.SHA256]::Create()
        try{if([BitConverter]::ToString($hash.ComputeHash($bytes)).Replace('-','') -ne $digest){return}}
        finally{$hash.Dispose()}
        return @{at=$at;target=$target;bytes=$bytes}
    }finally{$stream.Dispose()}
}
function Expand-Code($bytes,$stage){
    Add-Type -AssemblyName System.IO.Compression
    $zip=[IO.Compression.ZipArchive]::new([IO.MemoryStream]::new($bytes,$false))
    try{
        foreach($name in $names){
            $item=$zip.GetEntry($name)
            if(!$item -or $item.Length -lt 1 -or $item.Length -gt 32MB){throw 'Invalid package'}
            $path=Join-Path $stage $name
            [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($path)) | Out-Null
            $inputStream=$item.Open()
            try{
                $out=[IO.File]::Create($path)
                try{$inputStream.CopyTo($out)}finally{$out.Dispose()}
            }finally{$inputStream.Dispose()}
        }
    }finally{$zip.Dispose()}
    # Schema changes require a separate migration and backup plan.
    if((Get-FileHash "$stage\server\schema.sql").Hash -ne (Get-FileHash "$app\server\schema.sql").Hash){throw 'Schema changed'}
}
function Restore-Code($backup){
    Check-Identity
    Check-App
    if(Healthy){Stop-Api}
    Copy-Code $backup $app
    Start-Api
}
function Run-Update {
    $s=[IO.File]::ReadAllText($statePath)|ConvertFrom-Json
    if($s.phase -eq 'draining'){
        # An interrupted copy must be restored before another request.
        $backup=Join-Path $vault ("backup-"+[long]$s.at)
        try{Restore-Code $backup;Save-State 'rolled-back' $s.at $s.current $s.target}
        catch{Save-State 'failed' $s.at $s.current $s.target;throw}
        return
    }
    if($s.phase -eq 'failed'){return}
    $pkg=Read-Package $s.at
    if(!$pkg){return}
    $at=$pkg.at;$target=$pkg.target
    $backup=Join-Path $vault "backup-$at"
    $stage=Join-Path $vault "stage-$at"
    $started=$false
    try{
        Check-Identity
        Check-App
        if(!(Healthy)){throw 'Preflight failed'}
        Check-Api
        Api-Task '/Query'
        Expand-Code $pkg.bytes $stage
        if($target -eq $s.current){
            foreach($file in $names){
                if((Get-FileHash (Join-Path $app $file)).Hash -ne (Get-FileHash (Join-Path $stage $file)).Hash){
                    throw 'Live files differ from the signed revision'
                }
            }
            Save-State 'ready' $at $target $target
            return
        }
        Copy-Code $app $backup
        Save-State 'draining' $at $s.current $target
        $status=Get-Release
        if($status.phase -ne 'draining' -or $status.at -ne $at){throw 'Missing deployment gate'}
        if($status.busy -ne $false){
            [IO.Directory]::Delete($backup,$true)
            Save-State 'busy' $at $s.current $target
            return
        }
        $started=$true
        Stop-Api
        Copy-Code $stage $app
        Start-Api
        if((Get-Release).at -ne $at){throw 'Missing deployment gateway'}
        Save-State 'ready' $at $target $target
    }catch{
        if(!$started){Save-State 'rejected' $at $s.current $target;throw}
        try{Restore-Code $backup;Save-State 'rolled-back' $at $s.current $target}
        catch{Save-State 'failed' $at $s.current $target;throw}
    }finally{
        if([IO.Directory]::Exists($stage)){[IO.Directory]::Delete($stage,$true)}
    }
    # Only trim numeric backup directories in the protected vault.
    if(([IO.File]::ReadAllText($statePath)|ConvertFrom-Json).phase -eq 'ready'){
        Get-ChildItem -LiteralPath $vault -Directory | Where-Object {$_.Name -match '^backup-\d{13}$'} |
            Sort-Object Name -Descending | Select-Object -Skip 3 | ForEach-Object {
                Check-Path $_.FullName
                [IO.Directory]::Delete($_.FullName,$true)
            }
    }
}
if($MyInvocation.InvocationName -ne '.'){Run-Update}
