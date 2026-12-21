# Local test build. The throwaway keystore stays outside source packages.
param([string]$Jdk='D:\SOFTWARE\Android-Studio\jbr',[string]$Sdk=$env:ANDROID_HOME)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$work=Join-Path $PWD 'work\android'
$bt=Join-Path $Sdk 'build-tools\36.0.0'
$jar=Join-Path $Sdk 'platforms\android-34\android.jar'
$java=Join-Path $Jdk 'bin\java.exe'
$apk=Join-Path $PWD 'Hotpot-v2.5.1-test.apk'
function Assert-BuildStep { if ($LASTEXITCODE -ne 0) {throw "Build command failed ($LASTEXITCODE)"} }
New-Item -ItemType Directory -Force -Path "$work\res\drawable-nodpi","$work\assets","$work\classes" | Out-Null
Copy-Item -LiteralPath art\Icon.png -Destination "$work\res\drawable-nodpi\hotpot.png"
Copy-Item -LiteralPath Play.html -Destination "$work\assets\Play.html"
python tools/arena_origin.py
Assert-BuildStep
& "$bt\aapt2.exe" compile --dir "$work\res" -o "$work\res.zip"
Assert-BuildStep
& "$bt\aapt2.exe" link -o "$work\raw.apk" -I $jar --manifest android\AndroidManifest.xml -A "$work\assets" "$work\res.zip"
Assert-BuildStep
& "$Jdk\bin\javac.exe" -source 8 -target 8 -encoding UTF-8 -bootclasspath $jar -d "$work\classes" android\ArenaActivity.java
Assert-BuildStep
& "$Jdk\bin\jar.exe" cf "$work\game.jar" -C "$work\classes" .
Assert-BuildStep
& $java -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --lib $jar --min-api 26 --output $work "$work\game.jar"
Assert-BuildStep
& "$Jdk\bin\jar.exe" uf "$work\raw.apk" -C $work classes.dex
Assert-BuildStep
& "$bt\zipalign.exe" -f 4 "$work\raw.apk" "$work\aligned.apk"
Assert-BuildStep
$store="$work\test-only.p12"
if(!(Test-Path -LiteralPath $store)){
 & "$Jdk\bin\keytool.exe" -genkeypair -keystore $store -storepass android -keypass android -alias localtest -keyalg RSA -keysize 2048 -validity 730 -dname 'CN=Hotpot Local Test'
 Assert-BuildStep
}
& $java -jar "$bt\lib\apksigner.jar" sign --ks $store --ks-pass pass:android --v4-signing-enabled false --out $apk "$work\aligned.apk"
Assert-BuildStep
& $java -jar "$bt\lib\apksigner.jar" verify --verbose $apk
Assert-BuildStep
& "$bt\aapt2.exe" dump badging $apk | Select-Object -First 10
Assert-BuildStep
