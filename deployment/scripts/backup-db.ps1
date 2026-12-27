<#
.SYNOPSIS
    PostgreSQL + PostGIS automated backup script for Smart Return Ride (Windows PowerShell).
.EXAMPLE
    .\backup-db.ps1 -DatabaseName smart_return_ride -User srr_admin -ContainerName srr-postgres
#>
param(
    [string]$BackupDir = "$PSScriptRoot\..\backups",
    [string]$DatabaseName = $env:POSTGRES_DB ?? "smart_return_ride",
    [string]$User = $env:POSTGRES_USER ?? "srr_admin",
    [string]$HostName = $env:PGHOST ?? "127.0.0.1",
    [int]$Port = 5432,
    [string]$ContainerName = "",
    [int]$RetentionDays = 14
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

$Timestamp = (Get-Date).ToUniversalTime().ToString("yyyyMMddTHHmmssZ")
$BackupFile = Join-Path $BackupDir "srr_${DatabaseName}_${Timestamp}.dump"

Write-Host "Starting PostgreSQL backup -> $BackupFile" -ForegroundColor Cyan

if ($ContainerName) {
    docker exec $ContainerName pg_dump -U $User -d $DatabaseName -Fc --no-owner --no-acl | Set-Content -Path $BackupFile -AsByteStream
} elseif ($env:DATABASE_URL) {
    pg_dump $env:DATABASE_URL -Fc --no-owner --no-acl -f $BackupFile
} else {
    pg_dump -h $HostName -p $Port -U $User -d $DatabaseName -Fc --no-owner --no-acl -f $BackupFile
}

if (-not (Test-Path $BackupFile) -or ((Get-Item $BackupFile).Length -eq 0)) {
    throw "Backup failed: output file is missing or empty."
}

$Hash = (Get-FileHash -Path $BackupFile -Algorithm SHA256).Hash
"$Hash  $(Split-Path $BackupFile -Leaf)" | Out-File -FilePath "${BackupFile}.sha256" -Encoding utf8

# Prune backups older than RetentionDays
$Cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupDir -File | Where-Object { $_.LastWriteTime -lt $Cutoff } | Remove-Item -Force

Write-Host "Backup completed successfully. SHA256: $Hash" -ForegroundColor Green
