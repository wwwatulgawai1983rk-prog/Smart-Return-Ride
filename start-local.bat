@echo off
title Smart Return Ride - Local Launcher
echo ===================================================
echo   SMART RETURN RIDE - Starting Local PC Environment
echo ===================================================
echo.
echo [1/3] Starting Backend API + WebSocket Server (Port 4000)...
start "SRR Backend (Port 4000)" cmd /k "cd /d "%~dp0backend" && npm run dev"

echo [2/3] Starting Admin Control Panel (Port 5173)...
start "SRR Admin Panel (Port 5173)" cmd /k "cd /d "%~dp0admin_panel" && npm run dev"

echo [3/3] Starting Public Tunnel for Android APKs (auto-reconnect)...
start "SRR Phone Tunnel" powershell -ExecutionPolicy Bypass -File "%~dp0scripts\start-tunnel.ps1"

timeout /t 4 /nobreak >nul
start http://localhost:5173
start http://localhost:5173/mobile-demo.html

echo.
echo All services are starting!
echo   Admin Panel:           http://localhost:5173
echo   Customer/Driver Demo:  http://localhost:5173/mobile-demo.html
echo   Backend API:           http://localhost:4000/api/v1/health
echo   Phone Tunnel URL:      https://some-candles-tease-hqx3.loca.lt/api/v1/health
echo   Admin Login:           admin@smartreturnride.in / Admin@SRR2026!
echo.
pause
