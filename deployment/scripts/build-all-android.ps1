<#
.SYNOPSIS
    Builds both Customer and Driver Android release APKs and AABs sequentially.
#>
param(
    [string]$ApiBaseUrl = "https://api.yourdomain.com/api/v1",
    [string]$WsUrl = "wss://api.yourdomain.com/ws",
    [string]$RazorpayKeyId = "",
    [ValidateSet("apk", "aab", "both")]
    [string]$Target = "both",
    [switch]$SkipTests
)

$ErrorActionPreference = "Stop"

Write-Host "=== Building Smart Return Ride Customer App ===" -ForegroundColor Magenta
& "$PSScriptRoot\build-android-customer.ps1" -ApiBaseUrl $ApiBaseUrl -WsUrl $WsUrl -RazorpayKeyId $RazorpayKeyId -Target $Target -SkipTests:$SkipTests

Write-Host "=== Building Smart Return Ride Driver App ===" -ForegroundColor Magenta
& "$PSScriptRoot\build-android-driver.ps1" -ApiBaseUrl $ApiBaseUrl -WsUrl $WsUrl -Target $Target -SkipTests:$SkipTests

Write-Host "All Android release artifacts generated under deployment\releases\" -ForegroundColor Green
