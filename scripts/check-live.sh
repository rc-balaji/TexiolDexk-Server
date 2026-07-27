#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-${DEXK_SERVER_URL:-}}"
if [[ -z "$BASE_URL" ]]; then
  echo "Usage: $0 https://your-worker.workers.dev" >&2
  echo "Or set DEXK_SERVER_URL." >&2
  exit 2
fi
BASE_URL="${BASE_URL%/}"

curl --fail --silent --show-error "$BASE_URL/health"
printf '\n'
curl --fail --silent --show-error "$BASE_URL/v2/bootstrap"
printf '\nMonitor: %s/monitor\n' "$BASE_URL"
