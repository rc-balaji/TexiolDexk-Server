#!/usr/bin/env bash
set -euo pipefail

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20+ is required." >&2
  exit 1
fi

npm install
npx wrangler login

random_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -base64 48 | tr -d '\n'
  else
    node -e 'console.log(require("crypto").randomBytes(48).toString("base64url"))'
  fi
}

AUTH_SECRET="$(random_secret)"
ADMIN_SECRET="$(random_secret)"

printf '%s' "$AUTH_SECRET" | npx wrangler secret put AUTH_HMAC_SECRET
printf '%s' "$ADMIN_SECRET" | npx wrangler secret put ADMIN_TOKEN

npm run verify
npm run deploy

echo
echo "Deployment finished. Copy the workers.dev URL printed above."
echo "Store this admin token securely; it is not written to disk:"
echo "$ADMIN_SECRET"
