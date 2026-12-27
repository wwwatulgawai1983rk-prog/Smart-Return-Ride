<#
.SYNOPSIS
    Builds release APK and Google Play AAB for the Smart Return Ride Customer Android App.
.EXAMPLE
    .\build-android-customer.ps1 -ApiBaseUrl "https://api.yourdomain.com/api/v1" -WsUrl "wss://api.yourdomain.com/ws"
#>
param(
    [string]$ApiBaseUrl = "https://api.yourdomain.com/api/v1",
    [string]$WsUrl = "wss://api.yourdomain.com/ws",
    [string]$RazorpayKeyId = "",
    [ValidateSet("apk", "aab", "both")]
    [string]$Target = "both",
    [switch]$SkipTests,
    [switch]$SplitPerAbi
)

$ErrorActionPreference = "Stop"

$RepoRoot = Resolve-Path "$PSScriptRoot\..\.."
$AppDir = Join-Path $RepoRoot "customer_android_app"
$ReleaseOutDir = Join-Path $RepoRoot "deployment\releases\customer"

if (-not (Test-Path $AppDir)) {
    throw "Customer app directory not found: $AppDir"
}

if (-not (Get-Command flutter -ErrorAction SilentlyContinue)) {
    throw "Flutter SDK is not installed or not in PATH. Install Flutter 3.x + Android SDK before building."
}

$LocalProps = Join-Path $AppDir "android\local.properties"
if (-not (Test-Path $LocalProps)) {
    Write-Warning "android\local.properties not found. Ensure MAPS_API_KEY and sdk.dir are configured."
}

$KeyProps = Join-Path $AppDir "android\key.properties"
if (-not (Test-Path $KeyProps)) {
    Write-Warning "android\key.properties not found. Release build may fall back to debug signing or fail."
}

if (-not (Test-Path $ReleaseOutDir)) {
    New-Item -ItemType Directory -Path $ReleaseOutDir -Force | Out-Null
}

Push-Location $AppDir
try {
    Write-Host "[1/5] Fetching Flutter packages..." -ForegroundColor Cyan
    flutter pub get

    Write-Host "[2/5] Running static analyzer..." -ForegroundColor Cyan
    flutter analyze --no-fatal-infos

    if (-not $SkipTests) {
        if (Test-Path (Join-Path $AppDir "test")) {
            Write-Host "[3/5] Running Flutter unit/widget tests..." -ForegroundColor Cyan
            flutter test
        }
    }

    $DartDefines = @(
        "--dart-define=API_BASE_URL=$ApiBaseUrl",
        "--dart-define=WS_URL=$WsUrl"
    )
    if ($RazorpayKeyId) {
        $DartDefines += "--dart-define=RAZORPAY_KEY_ID=$RazorpayKeyId"
    }

    $Timestamp = Get-Date -Format "yyyyMMdd-HHmm"

    if ($Target -in @("apk", "both")) {
        Write-Host "[4/5] Building Release APK..." -ForegroundColor Cyan
        $ApkArgs = @("build", "apk", "--release") + $DartDefines
        if ($SplitPerAbi) { $ApkArgs += "--split-per-abi" }
        & flutter @ApkArgs
        if ($LASTEXITCODE -ne 0) { throw "flutter build apk failed." }

        Get-ChildItem "$AppDir\build\app\outputs\flutter-apk\*.apk" | ForEach-Object {
            $Dest = Join-Path $ReleaseOutDir "srr-customer-$Timestamp-$($_.Name)"
            Copy-Item $_.FullName $Dest -Force
            Write-Host "Copied APK -> $Dest" -ForegroundColor Green
        }
    }

    if ($Target -in @("aab", "both")) {
        Write-Host "[5/5] Building Google Play Release App Bundle (AAB)..." -ForegroundColor Cyan
        $AabArgs = @("build", "appbundle", "--release") + $DartDefines
        & flutter @AabArgs
        if ($LASTEXITCODE -ne 0) { throw "flutter build appbundle failed." }

        $AabSrc = "$AppDir\build\app\outputs\bundle\release\app-release.aab"
        if (Test-Path $AabSrc) {
            $AabDest = Join-Path $ReleaseOutDir "srr-customer-$Timestamp-release.aab"
            Copy-Item $AabSrc $AabDest -Force
            Write-Host "Copied AAB -> $AabDest" -ForegroundColor Green
        }
    }
}
finally {
    Pop-Location
}
