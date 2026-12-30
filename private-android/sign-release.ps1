$ErrorActionPreference = 'Stop'
$tools = Join-Path $env:LOCALAPPDATA 'Android\Sdk\build-tools\36.0.0'
$keys = Join-Path $env:LOCALAPPDATA 'PrivatePlannerSigning'
$store = Join-Path $keys 'planner.p12'
$pass = Join-Path $keys 'pass.txt'
$unsigned = Join-Path $PSScriptRoot 'app\build\outputs\apk\release\app-release-unsigned.apk'
if (!(Test-Path -LiteralPath $unsigned)) { throw 'Run gradle :app:assembleRelease first.' }
New-Item -ItemType Directory -Force -Path $keys | Out-Null
if (!(Test-Path -LiteralPath $store)) {
    if (!(Test-Path -LiteralPath $pass)) {
        $bytes = New-Object byte[] 32
        [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
        [IO.File]::WriteAllText($pass,[Convert]::ToBase64String($bytes))
    }
    & keytool -genkeypair -keystore $store -storetype PKCS12 '-storepass:file' $pass -alias planner -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Private Planner'
    if ($LASTEXITCODE) { throw 'Signing key generation failed.' }
}
$apk = Join-Path (Split-Path (Split-Path $PSScriptRoot)) 'Private-Planner.apk'
& "$tools\apksigner.bat" sign --ks $store --ks-pass "file:$pass" --out $apk $unsigned
if ($LASTEXITCODE) { throw 'Signing failed.' }
& "$tools\apksigner.bat" verify --verbose $apk
if ($LASTEXITCODE) { throw 'Verification failed.' }
& "$tools\aapt.exe" dump badging $apk | Select-String "package:|uses-permission|debuggable|sdkVersion|application-label:"
Get-FileHash $apk | Format-List
