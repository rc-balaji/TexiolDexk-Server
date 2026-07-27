param([string]$ServerUrl = 'https://texiol-dexk-server.rcbalaji2003.workers.dev')
$ErrorActionPreference = 'Stop'
$base = $ServerUrl.TrimEnd('/')
$health = Invoke-RestMethod "$base/health"
$bootstrap = Invoke-RestMethod "$base/v2/bootstrap"
Write-Host "Health: $($health.status), version $($health.version)" -ForegroundColor Green
Write-Host "STUN: $($bootstrap.stunUrls -join ', ')"
Write-Host "TURN visible without device authentication: $($bootstrap.turnEnabled) (expected: False)"
Write-Host "Monitor: $base/monitor"
