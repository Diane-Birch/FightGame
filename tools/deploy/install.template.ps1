#Requires -Version 5.1
#Requires -RunAsAdministrator
# Only run the generated, hash-checked installation file.
$ErrorActionPreference='Stop'
$root='C:\Program Files\FightGameDeploy'
$revision='__REV__'
$utf8=[Text.UTF8Encoding]::new($false)
if($revision -notmatch '^[a-f0-9]{40}$'){throw 'Use the generated installer'}
$scheduler=New-Object -ComObject Schedule.Service
$scheduler.Connect()
$folder=$scheduler.GetFolder('\')
if(Test-Path -LiteralPath $root){throw 'Installer already present. Check deployment status.'}
function Protect-Dir($path,$access){
    $flags=@('/inheritance:r','/grant:r','*S-1-5-18:(OI)(CI)F','*S-1-5-32-544:(OI)(CI)F')
    if($access){$flags+="*S-1-5-19:(OI)(CI)$access"}
    & "$env:SystemRoot\System32\icacls.exe" $path @flags | Out-Null
    if($LASTEXITCODE){throw 'Cannot protect deployment directory'}
}
function Assert-Idle {
    $tcp=[Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties()
    for($i=0;$i -le 12;$i++){
        $active=$tcp.GetActiveTcpConnections()|Where-Object {$_.LocalEndPoint.Port -eq 8787 -and $_.State -eq 'Established'}
        if(!$active){return}
        Start-Sleep -Seconds 1
    }
    throw 'Active game connections. Retry when idle.'
}
Assert-Idle
$created=$false;$registered=$false;$stopped=$false
try{
    New-Item -ItemType Directory -Path $root|Out-Null
    $created=$true
    Protect-Dir $root 'RX'
    foreach($name in 'private','inbox'){New-Item -ItemType Directory -Path "$root\$name"|Out-Null}
    Protect-Dir "$root\private" ''
    Protect-Dir "$root\inbox" 'M'
    [IO.File]::WriteAllText("$root\public.xml",'__XML__',$utf8)
    [IO.File]::WriteAllText("$root\key.json",'__JWK__',$utf8)
    [IO.File]::WriteAllBytes("$root\worker.ps1",[Convert]::FromBase64String('__WORKER__'))
    [IO.File]::WriteAllBytes("$root\gateway.cjs",[Convert]::FromBase64String('__GATEWAY__'))
    [IO.File]::WriteAllBytes("$root\private\index.js",[Convert]::FromBase64String('__INDEX__'))
    . "$root\worker.ps1"
    Check-Identity
    Check-App
    if(!(Healthy)){throw 'API offline before installation'}
    Check-Api
    $expected='__HASHES__'|ConvertFrom-Json
    foreach($file in $names){
        if($file -ne 'server/index.js' -and (Get-FileHash (Join-Path $app $file)).Hash -ne $expected.$file){throw "Baseline mismatch: $file"}
    }
    $original="$root\private\original"
    Copy-Code $app $original
    Save-State 'ready' 0 $revision $revision
    $def=$scheduler.NewTask(0)
    $def.RegistrationInfo.Description='Verify signed FightGame bundles and refresh FightGameAPI when idle.'
    $def.Principal.UserId='S-1-5-18'
    $def.Principal.LogonType=5
    $def.Settings.MultipleInstances=2
    $def.Settings.ExecutionTimeLimit='PT4M'
    $def.Settings.StartWhenAvailable=$true
    $trigger=$def.Triggers.Create(1)
    $trigger.StartBoundary=(Get-Date).AddSeconds(15).ToString('yyyy-MM-ddTHH:mm:ss')
    $trigger.Repetition.Interval='PT1M'
    $action=$def.Actions.Create(0)
    $action.Path="$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
    $action.WorkingDirectory=$root
    $action.Arguments='-NoProfile -NonInteractive -File "C:\Program Files\FightGameDeploy\worker.ps1"'
    Assert-Idle
    Stop-Api
    $stopped=$true
    [IO.File]::Copy("$root\private\index.js","$app\server\index.js",$true)
    Start-Api
    if((Get-Release).current -ne $revision){throw 'Gateway failed'}
    $job=$folder.RegisterTaskDefinition('FightGameDeploy',$def,2,'SYSTEM',$null,5)
    $registered=$true
    $job.Run($null)|Out-Null
    Write-Host "Ready: $revision. FightGameDeploy installed."
}catch{
    $problem=$_
    if($registered){$folder.DeleteTask('FightGameDeploy',0)}
    if($stopped){
        if(Healthy){Stop-Api}
        [IO.File]::Copy("$original\server\index.js","$app\server\index.js",$true)
    }
    if($created){Rename-Item -LiteralPath $root -NewName ('FightGameDeploy-failed-'+(Get-Date -Format 'yyyyMMddHHmmssfff'))}
    if($stopped){Start-Api}
    throw $problem
}
