$ErrorActionPreference = "Stop"

function New-RandomSecret {
    $bytes = New-Object byte[] 48
    [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
    return [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

npm install
npx wrangler login

$authSecret = New-RandomSecret
$adminSecret = New-RandomSecret

$authSecret | npx wrangler secret put AUTH_HMAC_SECRET
$adminSecret | npx wrangler secret put ADMIN_TOKEN

npm run verify
npm run deploy

Write-Host ""
Write-Host "Deployment finished. Copy the workers.dev URL printed above."
Write-Host "Store this admin token securely; it is not written to disk:"
Write-Host $adminSecret
