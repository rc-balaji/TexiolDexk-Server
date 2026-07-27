#!/usr/bin/env bash
set -euo pipefail

command -v node >/dev/null 2>&1 || { echo "Node.js 22+ is required." >&2; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "npm is required." >&2; exit 1; }

npm install --no-audit --no-fund
npx wrangler --version

echo
printf '%s\n' "Cloudflare login will open in your browser when needed."
npx wrangler login

echo
printf '%s\n' "Store the existing AUTH_HMAC_SECRET. Changing it invalidates existing client sessions."
npx wrangler secret put AUTH_HMAC_SECRET
printf '%s\n' "Store the existing ADMIN_TOKEN used by /monitor."
npx wrangler secret put ADMIN_TOKEN

echo
printf '%s\n' "Setup complete. Run ./scripts/deploy.sh to verify and deploy."
