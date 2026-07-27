# Changelog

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
