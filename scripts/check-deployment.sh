#!/usr/bin/env bash
set -euo pipefail
BASE_URL="${1:-}"
if [[ -z "$BASE_URL" ]]; then
  echo "Usage: ./scripts/check-deployment.sh https://texiol-dexk-server.<subdomain>.workers.dev" >&2
  exit 1
fi
curl --fail --silent --show-error "$BASE_URL/health"
echo
curl --fail --silent --show-error "$BASE_URL/v2/bootstrap"
echo
