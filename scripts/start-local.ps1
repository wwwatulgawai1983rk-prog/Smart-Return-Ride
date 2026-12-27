Write-Host "Starting Smart Return Ride (Backend + Admin Panel)..." -ForegroundColor Cyan

$root = Split-Path -Parent $PSScriptRoot
Start-Process cmd.exe -ArgumentList "/k", "cd /d `"$root\backend`" && npm run dev"
Start-Process cmd.exe -ArgumentList "/k", "cd /d `"$root\admin_panel`" && npm run dev"

Start-Sleep -Seconds 3
Start-Process "http://localhost:5173"

Write-Host "Admin Panel: http://localhost:5173" -ForegroundColor Green
Write-Host "Backend API: http://localhost:4000/api/v1/health" -ForegroundColor Green
Write-Host "Admin Login: admin@smartreturnride.in / Admin@SRR2026!" -ForegroundColor Yellow
