# Changelog

## 2.1.4

- Added limited Showcase Relay protocol for private free demonstrations when direct WebRTC fails.
- Added a separate relay-frame rate bucket and no-ack/no-monitor-per-chunk routing.
- Added relay category and counters to the protected monitor.
- Corrected monitor privacy wording to distinguish non-persistence from transient forwarding.
- Advertises protocol version 6 and Showcase Relay capability through `/v2/bootstrap`.
- Added protocol and payload-size regression tests.

## 2.1.3

- Enforced a single newest WebSocket registration per Device ID.
- Delivered each signalling envelope to only the newest live connection.
- Added connection replacement visibility to the protected monitor.
- Kept API v2, Durable Object names, enrolled IDs and authentication secrets compatible.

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
