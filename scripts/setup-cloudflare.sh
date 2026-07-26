#!/usr/bin/env bash
set -euo pipefail

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 22 or 24 is required." >&2
  exit 1
fi

npm install
npx wrangler login
npx wrangler whoami
npm run verify

random_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -base64 48 | tr -d '\n' | tr '+/' '-_' | tr -d '='
  else
    node -e 'console.log(require("crypto").randomBytes(48).toString("base64url"))'
  fi
}

AUTH_SECRET="$(random_secret)"
ADMIN_SECRET="$(random_secret)"
TEMP_SECRETS="$(mktemp)"
trap 'rm -f "$TEMP_SECRETS"' EXIT

node -e 'const fs=require("fs"); fs.writeFileSync(process.argv[1], JSON.stringify({AUTH_HMAC_SECRET:process.argv[2],ADMIN_TOKEN:process.argv[3]}));' "$TEMP_SECRETS" "$AUTH_SECRET" "$ADMIN_SECRET"

npx wrangler deploy --secrets-file "$TEMP_SECRETS"

echo
echo "Deployment finished. Copy the workers.dev URL printed above."
echo "Store this ADMIN_TOKEN securely; it is not written into the repository:"
echo "$ADMIN_SECRET"
