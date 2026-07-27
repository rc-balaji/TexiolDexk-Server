# TexiolDexk-Server v2.1.1

Cloudflare Worker and Durable Objects service for Texiol's Dexk device identity, presence, connection requests and WebRTC signalling.

## What changed in v2.1.1

- Fixes the `Control channel timeout` root cause where v2.1.0 host answer/ICE messages containing `requestId: null` were rejected before delivery.
- Treats legacy null optional correlation IDs as omitted while still rejecting oversized or malformed string IDs.
- Adds `messageType` and `sessionId` to delivery acknowledgements for clearer client and monitor correlation.
- Keeps the protected live monitor, `session.cancel`, privacy-safe diagnostics, full `iceServers` bootstrap and optional TURN support.
- Keeps API v2, Durable Object class names and the original `global-device-registry-v2` identity, so existing enrolled device IDs remain valid.

## Real-time monitor

After deployment, open:

```text
https://your-worker.workers.dev/monitor
```

Enter the Worker `ADMIN_TOKEN`. The dashboard polls the protected snapshot endpoint and displays connected sockets, session requests, offer/answer/ICE routing, LAN fallback diagnostics, errors and cleanup events.

The monitor deliberately never stores or renders screen data, keyboard/mouse content, clipboard content, PINs, SDP bodies, raw ICE candidates or IP addresses. Only masked IDs, state names, candidate type counts and short error messages are retained. The event ring is capped at approximately 500 records.

## Required secrets

Keep the existing production secrets when deploying an update:

```powershell
npx wrangler secret put AUTH_HMAC_SECRET
npx wrangler secret put ADMIN_TOKEN
```

Do not put either value in `wrangler.jsonc`, GitHub, Mobile or Windows source.

## Optional TURN

Direct P2P remains the default. To enable a TURN relay, configure:

```powershell
npx wrangler secret put TURN_USERNAME
npx wrangler secret put TURN_CREDENTIAL
```

Set the non-secret URL list as a Worker variable or secret:

```text
TURN_URLS=turn:turn.example.com:3478?transport=udp,turn:turn.example.com:3478?transport=tcp
```

Both clients consume the returned `iceServers` array. TURN credentials must be scoped/rotated according to the provider's requirements.

## Build and deploy

Windows PowerShell:

```powershell
npm install
npm run verify
npx wrangler deploy
```

Linux/macOS:

```bash
./scripts/setup-cloudflare.sh   # first setup only
./scripts/deploy.sh
./scripts/check-live.sh https://your-worker.workers.dev
```

For GitHub deployment, configure `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets. Worker runtime secrets remain in Cloudflare and are not replaced by the source deployment.

## Endpoints

- `GET /`
- `GET /health`
- `GET /v2`
- `GET /v2/bootstrap`
- `POST /v2/auth/challenge`
- `POST /v2/devices/enroll`
- `POST /v2/auth/session`
- `GET /v2/ws`
- `POST /v2/devices/presence`
- `GET /monitor`
- `GET /v2/admin/monitor/snapshot` (`x-admin-token` required)
- `POST /v2/admin/monitor/clear` (`x-admin-token` required)
