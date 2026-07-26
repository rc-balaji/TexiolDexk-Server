# Dexk Server v2 Architecture

## Components

```text
Windows / Mobile client
        |
        | HTTPS + authenticated WebSocket
        v
Cloudflare Worker router
        |
        +--> DeviceRegistry Durable Object
        |      - Device ID assignment
        |      - Public-key mapping
        |      - Revocation state
        |
        +--> DeviceHub Durable Object per Device ID
               - Online WebSockets
               - Presence
               - Session request routing
               - SDP / ICE signalling
```

## Why Durable Objects

Every Device ID maps to one logical DeviceHub. The hub owns that device's live WebSockets and can hibernate while keeping them connected. This avoids a central in-memory server and allows the initial service to run on Cloudflare's free plan.

## Device identity

1. Client generates an Ed25519 key pair locally.
2. Server issues a signed, expiring challenge.
3. Client signs the challenge with its private key.
4. Server verifies the proof and assigns a 12-digit Device ID.
5. Server stores only the public key and public-key hash.
6. The private key never leaves the client.

The Device ID is a random identifier with a Luhn check digit. It does not contain or decrypt into an IP address.

## Signalling versus screen traffic

The server routes only small JSON messages:

- session.request / session.response
- signal.offer / signal.answer
- signal.ice
- session.close
- presence

Remote video, mouse movement, keyboard data, clipboard and files travel through the client-to-client WebRTC session, not through this Worker.

## Trust boundaries

- Host Allow/Decline remains mandatory in the Windows client.
- Signalling authentication does not grant remote-control permission.
- Access tokens expire after 15 minutes.
- Existing WebSockets may remain connected after their initial token expires; reconnect requires a new token.
- TURN is disabled until a controlled TURN service is configured.
