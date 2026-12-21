# Bundled game + online arena. Run from the project root on Windows.
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
if(!$env:HOTPOT_ORIGIN){throw 'Set HOTPOT_ORIGIN to the HTTP(S) origin running the arena server.'}
$llvmHome='D:\SOFTWARE\Anaconda\envs\torch_gpu\julia_env\pyjuliapkg\install'
if(Test-Path -LiteralPath "$llvmHome\bin"){
 $env:Path="$llvmHome\bin;"+$env:Path
 if(!$env:HOTPOT_LLD){$env:HOTPOT_LLD="$llvmHome\libexec\julia\lld.exe"}
}
$version=[regex]::Match([IO.File]::ReadAllText("$PWD\tools\ios.py"),'Hotpot-v(\d+\.\d+(?:\.\d+)?)\.html').Groups[1].Value
if(!$version){throw 'Check tools/ios.py'}
function Assert-GameBuildStep {if($LASTEXITCODE){throw "Failed with code $LASTEXITCODE"}}
New-Item -ItemType Directory -Path work -Force | Out-Null
node --test server/test.js tools/netplay.test.js
Assert-GameBuildStep
node tools/test.js
Assert-GameBuildStep
node tools/combo.js
Assert-GameBuildStep
node tools/state.js
Assert-GameBuildStep
node tools/boot.js
Assert-GameBuildStep
node tools/stress.js
Assert-GameBuildStep
node tools/decode.js
Assert-GameBuildStep
node tools/audioqa.js
Assert-GameBuildStep
node tools/mixcheck.js
Assert-GameBuildStep
Copy-Item -LiteralPath Play.html -Destination "Hotpot-v$version.html"
python tools/ios.py
Assert-GameBuildStep
& .\tools\android.ps1 *> "work\android-$version.log"
Get-Content -LiteralPath "work\android-$version.log" -Tail 19
Assert-GameBuildStep
python tools/source.py
Assert-GameBuildStep
