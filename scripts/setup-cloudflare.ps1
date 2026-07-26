$ErrorActionPreference = "Stop"

function New-RandomSecret {
    $bytes = New-Object byte[] 48
    [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
    return [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js 22 or 24 is required. Install Node.js, reopen PowerShell, and retry."
}

npm install
npx wrangler login
npx wrangler whoami
npm run verify

$authSecret = New-RandomSecret
$adminSecret = New-RandomSecret
$tempSecrets = Join-Path $env:TEMP ("dexk-worker-secrets-" + [Guid]::NewGuid().ToString("N") + ".json")

try {
    @{
        AUTH_HMAC_SECRET = $authSecret
        ADMIN_TOKEN = $adminSecret
    } | ConvertTo-Json | Set-Content -Path $tempSecrets -Encoding utf8

    npx wrangler deploy --secrets-file $tempSecrets
}
finally {
    if (Test-Path $tempSecrets) {
        Remove-Item $tempSecrets -Force
    }
}

Write-Host ""
Write-Host "Deployment finished. Copy the workers.dev URL printed above."
Write-Host "Store this ADMIN_TOKEN securely; it is not written into the repository:"
Write-Host $adminSecret
