import type { AccessClaims, ChallengeClaims } from "./types.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Web Crypto accepts BufferSource values backed by ArrayBuffer.
 * Newer TypeScript DOM types model Uint8Array as possibly backed by
 * SharedArrayBuffer, so pass an owned ArrayBuffer copy at the API boundary.
 */
function ownedArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlDecode(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  const result = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) result[index] = binary.charCodeAt(index);
  return result;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  if (secret.length < 32) throw new Error("AUTH_HMAC_SECRET must be at least 32 characters");
  return crypto.subtle.importKey("raw", ownedArrayBuffer(encoder.encode(secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function sha256Base64Url(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", ownedArrayBuffer(bytes));
  return base64UrlEncode(new Uint8Array(digest));
}

export async function publicKeyHash(publicKeyBase64Url: string): Promise<string> {
  const raw = base64UrlDecode(publicKeyBase64Url);
  if (raw.length !== 32) throw new Error("Ed25519 public key must be 32 bytes");
  return sha256Base64Url(raw);
}

export async function signToken<T extends object>(secret: string, payload: T): Promise<string> {
  const encodedPayload = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, ownedArrayBuffer(encoder.encode(encodedPayload)));
  return `${encodedPayload}.${base64UrlEncode(new Uint8Array(signature))}`;
}

export async function verifyToken<T extends { exp: number; typ: string }>(secret: string, token: string, expectedType: T["typ"]): Promise<T> {
  const [encodedPayload, encodedSignature, extra] = token.split(".");
  if (!encodedPayload || !encodedSignature || extra !== undefined) throw new Error("Malformed token");

  const key = await importHmacKey(secret);
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    ownedArrayBuffer(base64UrlDecode(encodedSignature)),
    ownedArrayBuffer(encoder.encode(encodedPayload))
  );
  if (!valid) throw new Error("Invalid token signature");

  const payload = JSON.parse(decoder.decode(base64UrlDecode(encodedPayload))) as T;
  if (payload.typ !== expectedType) throw new Error("Unexpected token type");
  if (!Number.isFinite(payload.exp) || payload.exp < Math.floor(Date.now() / 1000)) throw new Error("Token expired");
  return payload;
}

export async function issueChallenge(secret: string, publicKeyBase64Url: string, lifetimeSeconds = 120): Promise<{ token: string; expiresAt: number }> {
  const now = Math.floor(Date.now() / 1000);
  const claims: ChallengeClaims = {
    typ: "dexk-challenge",
    v: 2,
    nonce: crypto.randomUUID(),
    pkh: await publicKeyHash(publicKeyBase64Url),
    iat: now,
    exp: now + lifetimeSeconds
  };
  return { token: await signToken(secret, claims), expiresAt: claims.exp };
}

export async function issueAccessToken(secret: string, deviceId: string, pkh: string, lifetimeSeconds = 900): Promise<{ token: string; expiresAt: number }> {
  const now = Math.floor(Date.now() / 1000);
  const claims: AccessClaims = {
    typ: "dexk-access",
    v: 2,
    sub: deviceId,
    pkh,
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + lifetimeSeconds
  };
  return { token: await signToken(secret, claims), expiresAt: claims.exp };
}

export async function verifyEd25519Proof(publicKeyBase64Url: string, message: string, signatureBase64Url: string): Promise<boolean> {
  const publicKeyBytes = base64UrlDecode(publicKeyBase64Url);
  const signatureBytes = base64UrlDecode(signatureBase64Url);
  if (publicKeyBytes.length !== 32 || signatureBytes.length !== 64) return false;

  const key = await crypto.subtle.importKey("raw", ownedArrayBuffer(publicKeyBytes), { name: "Ed25519" }, false, ["verify"]);
  return crypto.subtle.verify(
    "Ed25519",
    key,
    ownedArrayBuffer(signatureBytes),
    ownedArrayBuffer(encoder.encode(message))
  );
}
