<#
.SYNOPSIS
    PostgreSQL + PostGIS database restore script for Smart Return Ride (Windows PowerShell).
.EXAMPLE
    .\restore-db.ps1 -BackupFile ..\backups\srr_smart_return_ride_20261129T120000Z.dump -Force
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$BackupFile,
    [string]$DatabaseName = $env:POSTGRES_DB ?? "smart_return_ride",
    [string]$User = $env:POSTGRES_USER ?? "srr_admin",
    [string]$HostName = $env:PGHOST ?? "127.0.0.1",
    [int]$Port = 5432,
    [string]$ContainerName = "",
    [switch]$Force
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupFile)) {
    throw "Backup file not found: $BackupFile"
}

$ChecksumFile = "${BackupFile}.sha256"
if (Test-Path $ChecksumFile) {
    $ExpectedHash = ((Get-Content $ChecksumFile -Raw).Trim() -split "\s+")[0]
    $ActualHash = (Get-FileHash -Path $BackupFile -Algorithm SHA256).Hash
    if ($ExpectedHash -ne $ActualHash) {
        throw "Checksum mismatch! Expected $ExpectedHash but got $ActualHash"
    }
    Write-Host "SHA256 checksum verified." -ForegroundColor Green
}

if (-not $Force) {
    $Confirm = Read-Host "WARNING: This will overwrite objects in '$DatabaseName'. Type YES to continue"
    if ($Confirm -ne "YES") {
        Write-Host "Restore cancelled."
        exit 0
    }
}

$ExtensionSql = "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto;"

if ($ContainerName) {
    docker exec -i $ContainerName psql -U $User -d $DatabaseName -c $ExtensionSql
    Get-Content -Path $BackupFile -AsByteStream | docker exec -i $ContainerName pg_restore -U $User -d $DatabaseName --clean --if-exists --no-owner --no-acl
} elseif ($env:DATABASE_URL) {
    psql $env:DATABASE_URL -c $ExtensionSql
    pg_restore --dbname=$env:DATABASE_URL --clean --if-exists --no-owner --no-acl $BackupFile
} else {
    psql -h $HostName -p $Port -U $User -d $DatabaseName -c $ExtensionSql
    pg_restore -h $HostName -p $Port -U $User -d $DatabaseName --clean --if-exists --no-owner --no-acl $BackupFile
}

Write-Host "Database restore completed successfully." -ForegroundColor Green
