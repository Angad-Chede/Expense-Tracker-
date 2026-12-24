$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$sdk = Join-Path $HOME 'AppData\Local\Android\Sdk'
$tools = Join-Path $sdk 'build-tools\36.0.0'
$platform = Join-Path $sdk 'platforms\android-36\android.jar'
$build = Join-Path $env:TEMP ("planner-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $build | Out-Null
function Invoke-BuildTool($tool) {
    & $tool @args
    if ($LASTEXITCODE -ne 0) { throw "$tool failed" }
}
Invoke-BuildTool javac -encoding UTF-8 -d "$build\test" src/Payment.java tests/PaymentTest.java
Invoke-BuildTool java -ea -cp "$build\test" in.personalplanner.review.PaymentTest
Invoke-BuildTool "$tools\aapt2.exe" compile --dir res -o "$build\res.zip"
Invoke-BuildTool "$tools\aapt2.exe" link -o "$build\app.apk" -I $platform --manifest AndroidManifest.xml "$build\res.zip"
Invoke-BuildTool javac --release 8 -encoding UTF-8 -cp $platform -d "$build\classes" src/Inbox.java src/Payment.java src/Payments.java
Invoke-BuildTool jar cf "$build\src.jar" -C "$build\classes" .
Invoke-BuildTool "$tools\d8.bat" --min-api 27 --lib $platform --output $build "$build\src.jar"
Invoke-BuildTool jar uf "$build\app.apk" -C $build classes.dex
Invoke-BuildTool "$tools\zipalign.exe" -f 4 "$build\app.apk" "$build\aligned.apk"
$keys = Join-Path $env:LOCALAPPDATA 'PlannerInboxSigning'
New-Item -ItemType Directory -Force -Path $keys | Out-Null
$store = Join-Path $keys 'planner.p12'
$pass = Join-Path $keys 'pass.txt'
if (!(Test-Path $store)) {
    if (!(Test-Path $pass)) {
    $bytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [IO.File]::WriteAllText($pass, [Convert]::ToBase64String($bytes))
    }
    Invoke-BuildTool keytool -genkeypair -keystore $store -storetype PKCS12 '-storepass:file' $pass -alias planner -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Personal Planner Inbox'
}
$output = Join-Path (Split-Path (Split-Path $PSScriptRoot)) 'Planner-Inbox.apk'
Invoke-BuildTool "$tools\apksigner.bat" sign --ks $store --ks-pass "file:$pass" --out $output "$build\aligned.apk"
Invoke-BuildTool "$tools\apksigner.bat" verify --verbose $output
Invoke-BuildTool "$tools\aapt.exe" dump permissions $output
Get-FileHash $output | Format-List
