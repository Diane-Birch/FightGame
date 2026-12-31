param([string]$Browser='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
 [string[]]$Cases=@('audio','arts','touch','keys','layout','timing','gestures','ttgestures','arena','victory','feast','online','signal','recovery','ring','sculpt','ink','strike','wardrobe','daily','inbox','news','article','social','wins','picker','webpicker','ttpicker','growth','profile','names','titles','academy','foyer','hall','webhall','tthall'))
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
node tools/smoke.js
if($LASTEXITCODE){ throw 'Fixture creation failed' }
node tools/ringqa.js
if($LASTEXITCODE){ throw 'Ring fixture creation failed' }
$env:LOCALAPPDATA="$PWD\work\edgeQLocal"
foreach($name in $Cases){
 if($name -notmatch '^[a-z]+$'){ throw 'Invalid case' }
 $url=([uri](Resolve-Path "work\$($name)QA.html").Path).AbsoluteUri
 $log="$PWD\work\$($name)QA.log"
 $process=Start-Process -FilePath $Browser -WindowStyle Hidden -ArgumentList @('--headless','--inprivate','--no-first-run','--disable-extensions','--disable-background-networking','--autoplay-policy=no-user-gesture-required','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size=1030,663','--virtual-time-budget=950','--enable-logging=stderr',"--user-data-dir=$PWD\work\edgeQA-clean","--screenshot=$PWD\work\$($name)QA.png",$url) -PassThru -Wait -RedirectStandardError $log
 $pass=Select-String -SimpleMatch "SMOKE PASS $name" -LiteralPath $log
 if(!$pass -or $process.ExitCode -ne 0 -or (Select-String -SimpleMatch 'Uncaught' -LiteralPath $log)){
  Select-String -LiteralPath $log -Pattern 'CONSOLE|QA error:|GL_INVALID' | Select-Object -Last 10
  throw "Check $name failed"
 }
 "PASS $name"
}
