$subdomain = "some-candles-tease-hqx3"
$port = 4000

while ($true) {
    Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Starting localtunnel for https://$subdomain.loca.lt -> localhost:$port ..." -ForegroundColor Cyan
    cmd /c "npx --yes localtunnel --port $port --subdomain $subdomain"
    Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Tunnel disconnected. Reconnecting in 2 seconds..." -ForegroundColor Yellow
    Start-Sleep -Seconds 2
}
