# Dexk Signalling Protocol v2

## Client-to-server WebSocket message types

| Type | Reliable meaning |
|---|---|
| `presence.ping` | Keepalive / latency probe |
| `session.request` | Ask target host to show approval UI |
| `session.response` | Allow or decline response |
| `signal.offer` | WebRTC SDP offer |
| `signal.answer` | WebRTC SDP answer |
| `signal.ice` | Trickle ICE candidate |
| `control.notice` | Non-sensitive session-state notification |
| `session.close` | End session |

All messages except `presence.ping` require a valid target Device ID.

## Server messages

| Type | Meaning |
|---|---|
| `server.ready` | WebSocket accepted |
| `server.delivery` | Target online/offline delivery result |
| `server.error` | Invalid or rate-limited client message |
| `presence.pong` | Keepalive response |

## Limits

- Maximum incoming WebSocket JSON message: 64 KiB
- Token-bucket signalling rate: 40 messages/sec sustained, burst 80
- Presence batch: maximum 24 Device IDs
- Device name: maximum 80 characters
- Access token: 15 minutes
- Challenge: 2 minutes
