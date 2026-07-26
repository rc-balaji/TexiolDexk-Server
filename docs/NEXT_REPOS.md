# Next repositories after server deployment

## TexiolDexk-Windows v2.0.0

Will consume the deployed server URL for:

- Device enrollment and permanent Device ID
- Online/offline presence
- Incoming session requests
- Host approval
- Pion WebRTC offer/answer/ICE
- Direct LAN first, internet P2P second
- Portable update page

## TexiolDexk-Mobile v2.0.0

Controller-only Android application:

- Scan Windows QR
- Enter Device ID
- Saved devices with presence
- WebRTC controller
- Touchscreen and touchpad modes
- No phone hosting or phone mirroring

Do not start hard-coding the client server URL until the Cloudflare Worker has been deployed and its final URL is known.
