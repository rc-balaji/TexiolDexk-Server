# Windows and Mobile Client Integration

After deployment, define:

```text
DEXK_SERVER_URL=https://texiol-dexk-server.<subdomain>.workers.dev
```

## First device enrollment

1. Generate an Ed25519 key pair locally.
2. Store the private key in Windows DPAPI or Android Keystore.
3. Send the raw 32-byte public key as base64url.

### Request challenge

```http
POST /v2/auth/challenge
Content-Type: application/json

{"publicKey":"BASE64URL_PUBLIC_KEY"}
```

Sign the returned `token` string exactly as UTF-8 bytes.

### Enroll

```http
POST /v2/devices/enroll
Content-Type: application/json

{
  "publicKey":"BASE64URL_PUBLIC_KEY",
  "challengeToken":"TOKEN",
  "signature":"BASE64URL_ED25519_SIGNATURE",
  "deviceName":"Office PC",
  "platform":"windows"
}
```

The response contains the permanent Device ID and a short-lived access token.

## Returning device login

Repeat challenge creation and call:

```http
POST /v2/auth/session
```

Include `deviceId`, public key, challenge token and signature.

## WebSocket

```text
wss://HOST/v2/ws?access_token=TOKEN&device_name=Office%20PC&platform=windows
```

The server sends `server.ready` after connection.

## Session request

```json
{
  "type":"session.request",
  "targetDeviceId":"682471095238",
  "requestId":"random-uuid",
  "payload":{
    "requestedMode":"view-and-control",
    "controllerName":"Dinesh Android"
  }
}
```

The target receives the same message with trusted server-added fields:

```json
{
  "v":2,
  "type":"session.request",
  "fromDeviceId":"...",
  "fromDeviceName":"...",
  "requestId":"...",
  "payload":{},
  "sentAt":0
}
```

## WebRTC signalling

Use these message types after host approval:

```text
signal.offer
signal.answer
signal.ice
session.close
```

Put the SDP or ICE candidate inside `payload`. The server does not inspect WebRTC content beyond JSON size/type validation.

## Presence

```http
POST /v2/devices/presence
Authorization: Bearer ACCESS_TOKEN
Content-Type: application/json

{"deviceIds":["682471095238","123456789015"]}
```

Use this endpoint for the saved-device Online/Offline indicators.

## Required client safeguards

- Host approval remains compulsory.
- Do not treat `online: true` as permission to connect.
- Pin each saved device to its public-key identity after the first approved connection.
- WebRTC DTLS fingerprints must be checked through the approved signalling session.
- Refresh access tokens before reconnecting.
