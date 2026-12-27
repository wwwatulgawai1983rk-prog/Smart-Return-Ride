<#
.SYNOPSIS
    Generates a JKS release signing keystore and key.properties template for Smart Return Ride Android apps.
.EXAMPLE
    .\generate-keystore.ps1 -AppType customer -KeyAlias srr-customer-release
#>
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("customer", "driver")]
    [string]$AppType,
    [string]$KeyAlias = "srr-$AppType-release",
    [string]$KeystoreDir = "$PSScriptRoot\..\keystores",
    [string]$DName = "CN=Smart Return Ride, OU=Mobile Engineering, O=Smart Return Ride Pvt Ltd, L=Pune, S=Maharashtra, C=IN"
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command keytool -ErrorAction SilentlyContinue)) {
    throw "Java 'keytool' not found in PATH. Install JDK 17+ and add its bin directory to PATH."
}

if (-not (Test-Path $KeystoreDir)) {
    New-Item -ItemType Directory -Path $KeystoreDir -Force | Out-Null
}

$KeystorePath = Join-Path $KeystoreDir "$AppType-release.jks"
if (Test-Path $KeystorePath) {
    throw "Keystore already exists at $KeystorePath. Refusing to overwrite existing signing key."
}

$StorePass = Read-Host -Prompt "Enter new keystore password (min 8 chars)" -AsSecureString
$PlainStorePass = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($StorePass))

& keytool -genkeypair `
    -v `
    -keystore $KeystorePath `
    -alias $KeyAlias `
    -keyalg RSA `
    -keysize 2048 `
    -validity 10000 `
    -storepass $PlainStorePass `
    -keypass $PlainStorePass `
    -dname $DName

$AppDir = if ($AppType -eq "customer") { "customer_android_app" } else { "driver_android_app" }
$AndroidDir = Join-Path (Resolve-Path "$PSScriptRoot\..\..") "$AppDir\android"
$KeyPropsTemplate = Join-Path $AndroidDir "key.properties.example"

@"
storePassword=CHANGE_ME
keyPassword=CHANGE_ME
keyAlias=$KeyAlias
storeFile=$KeystorePath
"@ | Out-File -FilePath $KeyPropsTemplate -Encoding ascii

Write-Host "Keystore generated: $KeystorePath" -ForegroundColor Green
Write-Host "Back up this JKS file securely! Copy key.properties.example -> key.properties and fill passwords (do not commit key.properties)." -ForegroundColor Yellow
