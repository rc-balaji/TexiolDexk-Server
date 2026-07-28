# TexiolDexk-Server v2.1.4

Cloudflare Worker and Durable Objects service for Texiol's Dexk device identity, presence, session approval signalling, WebRTC negotiation and a limited prototype relay.

## What changed in v2.1.4

- Added authenticated Showcase Relay message types: `relay.start`, `relay.ready`, `relay.control`, and `relay.frame`.
- Relays low-rate DXF2 frame chunks when direct LAN/WebRTC cannot connect.
- Uses a separate relay-frame rate bucket and suppresses per-chunk delivery acknowledgements/monitor records.
- The protected monitor shows relay starts and privacy-safe progress diagnostics without storing frame or control payloads.
- Keeps API v2, Durable Object class names, enrolled Device IDs and existing secrets unchanged.

## Real-time monitor

After deployment, open:

```text
https://your-worker.workers.dev/monitor
```

Enter the Worker `ADMIN_TOKEN`. The dashboard displays connected sockets, session requests, offer/answer/ICE routing, same-LAN probes, Showcase Relay starts, frame progress, cleanup and errors.

The monitor does not persist screen bytes, control payloads, keyboard/mouse content, clipboard content, PINs, SDP bodies, raw ICE candidates or IP addresses. During Showcase Relay, frame/control messages still transit the Worker in memory so it can forward them. They are not written to the monitor event ring.

## Required secrets

Keep the existing production secrets when deploying an update:

```powershell
npx wrangler secret put AUTH_HMAC_SECRET
npx wrangler secret put ADMIN_TOKEN
```

Do not put either value in `wrangler.jsonc`, GitHub, Mobile or Windows source.

## Optional TURN

TURN remains the correct production fallback. Showcase Relay is only a free private-demo path. To enable a TURN relay, configure:

```powershell
npx wrangler secret put TURN_USERNAME
npx wrangler secret put TURN_CREDENTIAL
```

Set the URL list as a Worker variable or secret:

```text
TURN_URLS=turn:turn.example.com:3478?transport=udp,turn:turn.example.com:3478?transport=tcp
```

## Build and deploy

```powershell
npm install
npm run verify
npx wrangler deploy
```

For GitHub deployment, configure `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets. Worker runtime secrets remain in Cloudflare and are not replaced by source deployment.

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

## Prototype safety boundary

Showcase Relay is intentionally low-rate and intended for a private demo only. It does not provide application-layer end-to-end encryption beyond TLS/WSS transport, persistence guarantees, large-scale abuse prevention, bandwidth accounting or an SLA. Do not market it as production AnyDesk-equivalent infrastructure.
