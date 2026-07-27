# Operations monitor

The monitor page is public to load but its data APIs require `x-admin-token`. The entered token stays in browser `sessionStorage` and is not written to the page URL.

Tracked data:

- socket connection/disconnection/error
- routed session, offer, answer and ICE message counts
- masked source/target IDs
- session/request identifiers
- safe WebRTC states (`new`, `checking`, `connected`, `failed`, etc.)
- data channel state
- host/srflx/prflx/relay candidate counts
- LAN fallback stage and short error messages

Never tracked:

- screen/video/frame bytes
- keyboard or mouse content
- clipboard content
- one-time PIN
- SDP text
- raw ICE candidate text or addresses
- access tokens, admin tokens or Worker secrets
