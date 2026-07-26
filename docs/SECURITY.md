# Security Notes

- Device private keys stay on the endpoint.
- Device enrollment requires Ed25519 proof of private-key possession.
- Access tokens are HMAC-SHA-256 signed and short-lived.
- Device IDs use a check digit for typo detection, not authentication.
- The server cannot authorize remote control; the Windows host must show an approval prompt.
- Signalling payloads are size-limited and message types are allow-listed.
- Remote screen and input traffic must use WebRTC DTLS/SRTP or encrypted DataChannels.
- Never put `AUTH_HMAC_SECRET`, `ADMIN_TOKEN`, Cloudflare tokens or signing keys in Git.
- Rotate Cloudflare API tokens and Worker secrets if exposed.
- TURN credentials, when added later, must be short-lived and minted server-side.
