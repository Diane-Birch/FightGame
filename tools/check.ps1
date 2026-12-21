param([string]$Browser='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
node tools/smoke.js
if($LASTEXITCODE){ throw 'Fixture creation failed' }
$env:LOCALAPPDATA="$PWD\work\edgeQLocal"
foreach($name in @('audio','arts','touch','keys','layout','timing','gestures','arena','victory','feast','online')){
 $url=([uri](Resolve-Path "work\$($name)QA.html").Path).AbsoluteUri
 $log="$PWD\work\$($name)QA.log"
 $process=Start-Process -FilePath $Browser -WindowStyle Hidden -ArgumentList @('--headless','--no-first-run','--disable-extensions','--disable-background-networking','--autoplay-policy=no-user-gesture-required','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size=1030,663','--virtual-time-budget=950','--enable-logging=stderr',"--user-data-dir=$PWD\work\edgeQ","--screenshot=$PWD\work\$($name)QA.png",$url) -PassThru -Wait -RedirectStandardError $log
 $pass=Select-String -SimpleMatch "SMOKE PASS $name" -LiteralPath $log
 if(!$pass -or $process.ExitCode -ne 0 -or (Select-String -SimpleMatch 'Uncaught' -LiteralPath $log)){
  Get-Content -LiteralPath $log -Tail 10
  throw "Check $name failed"
 }
 "PASS $name"
}
