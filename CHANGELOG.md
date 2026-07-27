# Changelog

## 2.1.3

- Enforces a single newest WebSocket registration per Device ID.
- Delivers each signalling envelope to only the newest live connection instead of broadcasting to stale sockets.
- Adds connection replacement visibility to the protected monitor.
- Keeps API v2, Durable Object names, enrolled IDs and authentication secrets compatible.

## 2.1.2

- Added privacy-safe frame-pipeline diagnostics for capture, chunk send, reassembly, decode and first render.
- Diagnostic monitor events now use stage-specific types such as `diag.first-frame-sent` and `diag.frame-decode-error`.
- Added First-frame path and Frame failures cards to `/monitor`.
- No screen bytes, JPEG data, input content, PINs, IP addresses, SDP or raw ICE candidates are stored.
- Existing API v2 routes, Durable Object names and enrolled Device IDs remain unchanged.

## 2.1.1

- Fixed the control-channel timeout root cause by accepting legacy JSON `null` values for optional correlation IDs and treating them as omitted.
- Added `messageType` and `sessionId` to delivery acknowledgements for deterministic client correlation.
- Added regression tests for host answer and ICE messages with a null `requestId`.
- Raised the advertised client signalling capability to protocol version 4 while keeping API v2 and existing Durable Object identities unchanged.

## 2.1.0

- Added protected real-time operations dashboard.
- Added privacy-safe client diagnostics and monitor counters.
- Added immediate session cancellation and visibility for stale-session cleanup.
- Added full ICE server bootstrap configuration and optional TURN support.
- Added same-LAN fallback capability announcement.
- Preserved compatibility with existing v2 enrolled devices and websocket message envelopes.
