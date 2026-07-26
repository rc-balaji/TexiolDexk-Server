# TexiolDexk-Server v2.0.1

Cloud signalling and device-presence service for **Texiol's Dexk**.

This repository is intentionally separate from:

- `TexiolDexk-Windows`
- `TexiolDexk-Mobile`

The server carries identity, presence and WebRTC signalling messages. It does **not** receive the remote screen, mouse stream, keyboard text, clipboard contents or transferred files.

## Included in v2.0.1

- Stable server-assigned 12-digit Dexk Device IDs
- Ed25519 device proof
- Short-lived HMAC access tokens
- WebSocket signalling using hibernating Cloudflare Durable Objects
- Online/offline presence for saved devices
- Session request/response routing
- WebRTC offer, answer and ICE-candidate routing
- STUN bootstrap configuration
- Update-manifest endpoints for future Windows and Mobile releases
- Request-size limits and per-connection signalling rate limits
- Admin statistics endpoint
- GitHub CI and Cloudflare deployment workflow

## Fastest deployment

### Windows PowerShell

```powershell
./scripts/setup-cloudflare.ps1
```

### macOS/Linux

```bash
./scripts/setup-cloudflare.sh
```

The script installs dependencies, opens Cloudflare login, creates required secrets, runs tests and deploys the Worker.

After deploy, Cloudflare prints a URL similar to:

```text
https://texiol-dexk-server.<your-subdomain>.workers.dev
```

Save that URL. It becomes the `DEXK_SERVER_URL` used by the Windows and Mobile v2 repositories.

## Manual commands

```bash
npm install
npx wrangler login
npx wrangler secret put AUTH_HMAC_SECRET
npx wrangler secret put ADMIN_TOKEN
npm run verify
npm run deploy
```

## Health check

```bash
curl https://YOUR-WORKER.workers.dev/health
curl https://YOUR-WORKER.workers.dev/v2/bootstrap
```

## GitHub deployment

Create these repository secrets:

```text
CLOUDFLARE_ACCOUNT_ID
CLOUDFLARE_API_TOKEN
```

Run **Deploy Texiol Dexk Server** from GitHub Actions. Cloudflare Worker runtime secrets (`AUTH_HMAC_SECRET`, `ADMIN_TOKEN`) must be created once using Wrangler or the Cloudflare dashboard.

## Important scope

v2.0.1 is the signalling foundation. Direct P2P media and input are implemented in the Windows and Mobile clients after this server URL is available. TURN relay is intentionally disabled in this first free deployment.

See `docs/FREE_DEPLOYMENT.md` and `docs/CLIENT_INTEGRATION.md`.

## First-time Cloudflare user

Follow [`docs/CLOUDFLARE_FROM_SCRATCH.md`](docs/CLOUDFLARE_FROM_SCRATCH.md). It includes account creation, local Wrangler login, secrets, deployment verification and GitHub Actions setup.

## v2.0.1 build hotfix

This release fixes current TypeScript Web Crypto overload errors and upgrades GitHub Actions to `actions/setup-node@v5` with Node.js 24. See [`docs/V2.0.1_HOTFIX.md`](docs/V2.0.1_HOTFIX.md).
