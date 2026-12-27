#Requires -Version 5.1
[CmdletBinding()]
param([switch]$CheckPackage,[switch]$ChangeSecret)
$ErrorActionPreference='Stop'
$root='C:\FightGameCloud'
$private='C:\FightGamePrivate'
$config=Join-Path $private 'server.env'
$task='\FightGameAPI'
$app='wxd5fd21a617b44ee5'
$package=[IO.Path]::ChangeExtension($PSCommandPath,'zip')
$files=@('Play.html','mini\duel.js','server\cloud.js','server\index.js','server\league.js','server\schema.sql')
if((Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash -ne '__ZIP_SHA256__'){
    throw 'Release checksum mismatch. Download the matching PS1 and ZIP again.'
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip=[IO.Compression.ZipFile]::OpenRead($package)
try {
    foreach($file in $files){
        if(!$zip.GetEntry($file.Replace('\','/'))){throw "Missing release file: $file"}
    }
} finally {$zip.Dispose()}
Write-Host 'FightGame release verified.'
if($CheckPackage){return}
function Test-GameHealth {
    try {return ((Invoke-RestMethod 'http://127.0.0.1:8787/health' -TimeoutSec 3) -eq 'hotpot-v1')}
    catch {return $false}
}
function Test-LoginRoute([string]$route){
    try {Invoke-RestMethod "http://127.0.0.1:8787/cloud/$route" -Method Post -ContentType 'application/json' -Body '{}' -TimeoutSec 3 | Out-Null}
    catch {return ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 400)}
    return $false
}
function Invoke-GameTask([string]$operation){
    & "$env:SystemRoot\System32\schtasks.exe" $operation /TN $task | Out-Null
    if($LASTEXITCODE -ne 0){throw "FightGameAPI $operation failed ($LASTEXITCODE)."}
}
function Wait-GameIdle {
    # Live WebSockets and idle proxy connections share the loopback listener.
    # Allow HTTP keep-alives to drain, then fail closed before stopping the task.
    $tcp=[System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties()
    for($i=0;$i -le 10;$i++){
        $active=$tcp.GetActiveTcpConnections() | Where-Object {
            $_.LocalEndPoint.Port -eq 8787 -and $_.State -eq 'Established'
        }
        if(!$active){break}
        if($i -eq 10){throw 'Active game connections. Retry later. API was not stopped.'}
        Start-Sleep -Seconds 1
    }
}
function Stop-GameApi {
    Invoke-GameTask '/End'
    for($i=0;$i -lt 20;$i++){
        Start-Sleep -Milliseconds 500
        if(!(Test-GameHealth)){return}
    }
    throw 'API has not stopped. No files replaced.'
}
function Start-GameApi {
    Invoke-GameTask '/Run'
    for($i=0;$i -lt 30;$i++){
        Start-Sleep -Seconds 1
        if(Test-GameHealth){return}
    }
    throw 'API did not start.'
}
Invoke-GameTask '/Query'
if(!(Test-GameHealth) -or !(Test-LoginRoute 'login')){throw 'Current API failed preflight. No changes.'}
foreach($file in $files+@('node.exe','server\node_modules\ws\package.json','server\node_modules\mysql2\package.json')){
    if(!(Test-Path -LiteralPath (Join-Path $root $file) -PathType Leaf)){throw "Missing deployed file: $file"}
}
$utf8=New-Object System.Text.UTF8Encoding($false)
$before=[IO.File]::ReadAllText($config,$utf8)
if($before -notmatch '(?m)^\s*DB_NAME\s*=\s*fightgame\s*$'){throw 'Unexpected database. No changes.'}
if($before -match '(?m)^\s*WX_APP_ID\s*=' -and $before -notmatch "(?m)^\s*WX_APP_ID\s*=\s*$app\s*$"){
    throw 'Different WeChat AppID. No changes.'
}
$after=$before
if($ChangeSecret -or $before -notmatch '(?m)^\s*WX_APP_SECRET\s*=\s*[a-zA-Z0-9]{32}\s*$'){
    $secure=Read-Host "Enter current WeChat AppSecret for $app (hidden)" -AsSecureString
    try {
        $value=[Net.NetworkCredential]::new('',$secure).Password
        if($value -notmatch '^[a-zA-Z0-9]{32}$'){throw 'Invalid AppSecret format. No changes.'}
        $after=($after -replace '(?m)^[ \t]*WX_APP_SECRET[ \t]*=.*$','').TrimEnd()+"`r`nWX_APP_SECRET=$value`r`n"
    } finally {$value=$null;$secure.Dispose()}
}
if($after -notmatch '(?m)^\s*WX_APP_ID\s*='){$after=$after.TrimEnd()+"`r`nWX_APP_ID=$app`r`n"}
$stamp=Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$backup=Join-Path $private "before-$stamp"
$stage=Join-Path $private "release-$stamp"
[IO.Compression.ZipFile]::ExtractToDirectory($package,$stage)
foreach($file in $files){
    $dest=Join-Path $backup $file
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Copy-Item -LiteralPath (Join-Path $root $file) -Destination $dest
    if($file.EndsWith('.js')){
        & "$root\node.exe" --check (Join-Path $stage $file)
        if($LASTEXITCODE -ne 0){throw "Syntax error: $file"}
    }
}
Copy-Item -LiteralPath $config -Destination (Join-Path $backup 'server.env')
Write-Host "Backup: $backup"
Wait-GameIdle
Stop-GameApi
try {
    foreach($file in $files){
        $src=Join-Path $stage $file
        $dest=Join-Path $root $file
        Copy-Item -LiteralPath $src -Destination $dest -Force
        if((Get-FileHash -LiteralPath $src).Hash -ne (Get-FileHash -LiteralPath $dest).Hash){throw "Copy failed: $file"}
    }
    if($after -cne $before){[IO.File]::WriteAllText($config,$after,$utf8)}
    Start-GameApi
    if(!(Test-LoginRoute 'login') -or !(Test-LoginRoute 'wx-login')){throw 'Login route check failed.'}
    Write-Host 'Updated. Health and both login routes OK. Test WeChat sign-in from the client.'
} catch {
    Write-Warning 'Update failed. Restoring backup.'
    if(Test-GameHealth){Stop-GameApi}
    foreach($file in $files){Copy-Item -LiteralPath (Join-Path $backup $file) -Destination (Join-Path $root $file) -Force}
    [IO.File]::WriteAllText($config,$before,$utf8)
    Start-GameApi
    throw 'Update failed. Previous version restarted.'
}
