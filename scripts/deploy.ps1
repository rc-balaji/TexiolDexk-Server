param([switch]$SkipVerify)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 22+ is required.' }
if (-not $SkipVerify) {
  npm install --no-audit --no-fund
  npm run verify
}
npx wrangler deploy
Write-Host 'Deployment complete. Open /health and /monitor on the Worker URL.' -ForegroundColor Green
