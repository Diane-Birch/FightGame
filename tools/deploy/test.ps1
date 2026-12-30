#Requires -Version 5.1
# Isolated test. No real task, production key, game directory or network.
$ErrorActionPreference='Stop'
. "$PSScriptRoot\worker.ps1"
$root=Join-Path ([IO.Path]::GetTempPath()) ('fg-'+[guid]::NewGuid().ToString('N'))
$statePath=Join-Path $root 'state.json'
$inbox=Join-Path $root 'inbox\request.bin'
$vault=Join-Path $root 'private'
$app=Join-Path $root 'app'
function Healthy {return $true}
function Check-Api {}
function Check-Identity {}
function Get-Release {
    $s=[IO.File]::ReadAllText($statePath)|ConvertFrom-Json
    $s|Add-Member -NotePropertyName busy -NotePropertyValue $script:busy
    $s
}
function Stop-Api {$script:stops++}
function Start-Api {if($script:failOnce){$script:failOnce=$false;throw 'Simulated start failure'}}
function Api-Task($verb){if($verb -ne '/Query'){throw 'Unexpected task invocation'}}
function Assert-Test($value,$label){if(!$value){throw "FAIL: $label"};Write-Host "PASS $label"}
$opts=[Security.Cryptography.CngKeyCreationParameters]::new()
$opts.KeyUsage=[Security.Cryptography.CngKeyUsages]::Signing
$opts.ExportPolicy=[Security.Cryptography.CngExportPolicies]::None
$opts.Parameters.Add([Security.Cryptography.CngProperty]::new('Length',[BitConverter]::GetBytes([int]3072),0))
$key=[Security.Cryptography.CngKey]::Create([Security.Cryptography.CngAlgorithm]::Rsa,[NullString]::Value,$opts)
$rsa=[Security.Cryptography.RSACng]::new($key)
try{
    foreach($dir in $vault,"$root\inbox","$app\server","$app\mini"){[IO.Directory]::CreateDirectory($dir)|Out-Null}
    $p=$rsa.ExportParameters($false)
    $xml='<RSAKeyValue><Modulus>'+[Convert]::ToBase64String($p.Modulus)+'</Modulus><Exponent>'+[Convert]::ToBase64String($p.Exponent)+'</Exponent></RSAKeyValue>'
    [IO.File]::WriteAllText("$root\public.xml",$xml)
    foreach($file in $names){[IO.File]::WriteAllText((Join-Path $app $file),'next')}
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip="$root\test.zip"
    $archive=[IO.Compression.ZipFile]::Open($zip,'Create')
    try{foreach($name in $names){
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,(Join-Path $app $name),$name)|Out-Null
    }}finally{$archive.Dispose()}
    $bytes=[IO.File]::ReadAllBytes($zip)
    $rev='a'*40
    $digest=(Get-FileHash $zip).Hash.ToLowerInvariant()
    function Submit($time){
        $msg="FG1.$time.$rev.$digest"
        $sig=$rsa.SignData([Text.Encoding]::ASCII.GetBytes($msg),[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
        $header=[Text.Encoding]::ASCII.GetBytes("$msg."+[Convert]::ToBase64String($sig)+[char]10)
        [IO.File]::WriteAllBytes($inbox,($header+$bytes))
    }
    $entry="$app\server\index.js"
    [IO.File]::WriteAllText($entry,'old')
    $script:stops=0;$script:busy=$false
    Save-State 'ready' 0 ('b'*40) ('b'*40)
    Submit ((NowMs)-360000)
    Run-Update
    Assert-Test (!$script:stops -and !(Get-Release).at) 'expired'
    Submit (NowMs)
    $bad=[IO.File]::ReadAllBytes($inbox);$bad[200]=$bad[200] -bxor 1
    [IO.File]::WriteAllBytes($inbox,$bad)
    Run-Update
    Assert-Test (!$script:stops -and !(Get-Release).at) 'bad signature'
    Submit (NowMs)
    $bad=[IO.File]::ReadAllBytes($inbox);$bad[700]=$bad[700] -bxor 1
    [IO.File]::WriteAllBytes($inbox,$bad)
    Run-Update
    Assert-Test (!$script:stops -and !(Get-Release).at) 'bad digest'
    $script:busy=$true
    Submit (NowMs)
    Run-Update
    Assert-Test (!$script:stops -and (Get-Release).phase -eq 'busy') 'live game'
    $script:busy=$false;$script:failOnce=$true
    Submit (NowMs)
    Run-Update
    Assert-Test ((Get-Release).phase -eq 'rolled-back' -and [IO.File]::ReadAllText($entry) -eq 'old') 'rollback'
    Submit (NowMs)
    Run-Update
    Assert-Test ((Get-Release).current -eq $rev -and [IO.File]::ReadAllText($entry) -eq 'next') 'install'
    $n=$script:stops;Run-Update
    Assert-Test ($script:stops -eq $n) 'no replay'
    $verifyAt= [Math]::Max([long](NowMs),[long]((Get-Release).at+1))
    Submit $verifyAt
    Run-Update
    Assert-Test ($script:stops -eq $n -and (Get-Release).at -eq $verifyAt -and (Get-Release).phase -eq 'ready') 'verify without restart'
}finally{
    $rsa.Dispose();$key.Dispose()
    if((Split-Path $root -Parent).TrimEnd('\') -eq ([IO.Path]::GetTempPath()).TrimEnd('\') -and (Split-Path $root -Leaf) -match '^fg-[a-f0-9]{32}$'){
        Remove-Item -LiteralPath $root -Recurse -Force
    }
}
