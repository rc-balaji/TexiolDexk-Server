$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Install Node.js 22 or newer first.' }
npm install --no-audit --no-fund
npx wrangler --version
Write-Host ''
Write-Host 'Authenticate Wrangler if needed:' -ForegroundColor Cyan
Write-Host '  npx wrangler login'
Write-Host ''
Write-Host 'Required Worker secrets (do not commit their values):' -ForegroundColor Yellow
Write-Host '  npx wrangler secret put AUTH_HMAC_SECRET'
Write-Host '  npx wrangler secret put ADMIN_TOKEN'
Write-Host ''
Write-Host 'Optional TURN secrets:' -ForegroundColor Yellow
Write-Host '  npx wrangler secret put TURN_USERNAME'
Write-Host '  npx wrangler secret put TURN_CREDENTIAL'
Write-Host 'Set TURN_URLS as a Worker variable/secret only when a TURN service is available.'
