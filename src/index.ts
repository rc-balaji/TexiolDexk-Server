import { issueAccessToken, issueChallenge, publicKeyHash, verifyEd25519Proof, verifyToken } from "./auth.js";
import { isValidDeviceId, normalizeDeviceId } from "./device-id.js";
import { bearerToken, corsHeaders, jsonResponse, parseCsv, readJson } from "./http.js";
import { monitorPage } from "./monitor-page.js";
import type { AccessClaims, ChallengeClaims, Env, Platform } from "./types.js";

export { DeviceRegistry } from "./durable/registry.js";
export { DeviceHub } from "./durable/device-hub.js";

interface ProofRequest {
  publicKey: string;
  challengeToken: string;
  signature: string;
  deviceName?: string;
  platform?: Platform;
  deviceId?: string;
}

const DEFAULT_VERSION = "2.1.4";
const DEFAULT_STUN = ["stun:stun.cloudflare.com:3478"];

function registry(env: Env): DurableObjectStub {
  // Keep the original object name so existing enrolled identities remain valid after deployment.
  return env.DEVICE_REGISTRY.get(env.DEVICE_REGISTRY.idFromName("global-device-registry-v2"));
}

function serviceVersion(env: Env): string {
  return env.SERVICE_VERSION || DEFAULT_VERSION;
}

function serviceName(env: Env): string {
  return env.SERVICE_NAME || "Texiol Dexk Server";
}

function iceConfiguration(env: Env, includeTurn = false): { stunUrls: string[]; iceServers: RTCIceServer[]; turnEnabled: boolean } {
  const stunUrls = parseCsv(env.STUN_URLS);
  const effectiveStun = stunUrls.length ? stunUrls : DEFAULT_STUN;
  const iceServers: RTCIceServer[] = [{ urls: effectiveStun }];
  const turnUrls = parseCsv(env.TURN_URLS);
  const turnEnabled = includeTurn && turnUrls.length > 0 && Boolean(env.TURN_USERNAME) && Boolean(env.TURN_CREDENTIAL);
  if (turnEnabled) {
    iceServers.push({
      urls: turnUrls,
      username: env.TURN_USERNAME!,
      credential: env.TURN_CREDENTIAL!
    });
  }
  return { stunUrls: effectiveStun, iceServers, turnEnabled };
}

async function verifyProof(env: Env, body: ProofRequest): Promise<{ pkh: string; challenge: ChallengeClaims }> {
  const challenge = await verifyToken<ChallengeClaims>(env.AUTH_HMAC_SECRET, body.challengeToken, "dexk-challenge");
  const pkh = await publicKeyHash(body.publicKey);
  if (challenge.pkh !== pkh) throw new Error("Challenge does not belong to this public key");
  const validSignature = await verifyEd25519Proof(body.publicKey, body.challengeToken, body.signature);
  if (!validSignature) throw new Error("Invalid Ed25519 device proof");
  const consumeResponse = await registry(env).fetch("https://registry.internal/consume-challenge", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ nonce: challenge.nonce, expiresAt: challenge.exp })
  });
  if (!consumeResponse.ok) throw new Error("Challenge was already used");
  return { pkh, challenge };
}

async function requireAccess(env: Env, request: Request): Promise<AccessClaims> {
  const token = bearerToken(request) || new URL(request.url).searchParams.get("access_token");
  if (!token) throw new Error("Missing access token");
  return verifyToken<AccessClaims>(env.AUTH_HMAC_SECRET, token, "dexk-access");
}

function requireAdmin(env: Env, request: Request): Response | null {
  const token = request.headers.get("x-admin-token");
  if (!token || !env.ADMIN_TOKEN || token !== env.ADMIN_TOKEN) return jsonResponse({ error: "unauthorized" }, 401);
  return null;
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const version = serviceVersion(env);
  const name = serviceName(env);

  if (request.method === "GET" && url.pathname === "/") {
    return jsonResponse({
      product: name,
      version,
      status: "ok",
      documentation: "/v2",
      monitor: "/monitor"
    });
  }

  if (request.method === "GET" && url.pathname === "/health") {
    return jsonResponse({ status: "ok", version, time: new Date().toISOString() });
  }

  if (request.method === "GET" && url.pathname === "/monitor") {
    return new Response(monitorPage(name, version), {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        "x-frame-options": "DENY"
      }
    });
  }

  if (request.method === "GET" && url.pathname === "/v2") {
    return jsonResponse({
      apiVersion: 2,
      serviceVersion: version,
      endpoints: {
        challenge: "POST /v2/auth/challenge",
        enroll: "POST /v2/devices/enroll",
        session: "POST /v2/auth/session",
        socket: "GET /v2/ws?access_token=...",
        presence: "POST /v2/devices/presence",
        bootstrap: "GET /v2/bootstrap",
        monitor: "GET /monitor",
        monitorSnapshot: "GET /v2/admin/monitor/snapshot"
      }
    });
  }

  if (request.method === "GET" && url.pathname === "/v2/bootstrap") {
    let authenticated = false;
    const optionalToken = bearerToken(request) || url.searchParams.get("access_token");
    if (optionalToken) {
      try { await verifyToken<AccessClaims>(env.AUTH_HMAC_SECRET, optionalToken, "dexk-access"); authenticated = true; } catch { authenticated = false; }
    }
    const ice = iceConfiguration(env, authenticated);
    return jsonResponse({
      apiVersion: 2,
      serviceVersion: version,
      websocketPath: "/v2/ws",
      stunUrls: ice.stunUrls,
      iceServers: ice.iceServers,
      turnEnabled: ice.turnEnabled,
      sameLanFallback: true,
      protocolVersion: 6,
      showcaseRelay: { enabled: true, encryptedTransport: "wss", maxMessageBytes: 65_536, intendedUse: "prototype" },
      maxSignalMessageBytes: 65_536,
      accessTokenLifetimeSeconds: 900
    });
  }

  if (request.method === "POST" && url.pathname === "/v2/auth/challenge") {
    const body = await readJson<{ publicKey: string }>(request);
    if (!body.publicKey) throw new Error("publicKey is required");
    return jsonResponse(await issueChallenge(env.AUTH_HMAC_SECRET, body.publicKey));
  }

  if (request.method === "POST" && url.pathname === "/v2/devices/enroll") {
    const body = await readJson<ProofRequest>(request);
    const { pkh } = await verifyProof(env, body);
    const response = await registry(env).fetch("https://registry.internal/enroll", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        publicKey: body.publicKey,
        publicKeyHash: pkh,
        deviceName: (body.deviceName || "Dexk device").slice(0, 80),
        platform: body.platform || "unknown"
      })
    });
    if (!response.ok) return response;
    const result = await response.json() as { device: { deviceId: string } };
    const access = await issueAccessToken(env.AUTH_HMAC_SECRET, result.device.deviceId, pkh);
    return jsonResponse({ device: result.device, accessToken: access.token, accessTokenExpiresAt: access.expiresAt }, 201);
  }

  if (request.method === "POST" && url.pathname === "/v2/auth/session") {
    const body = await readJson<ProofRequest>(request);
    const deviceId = normalizeDeviceId(body.deviceId || "");
    if (!isValidDeviceId(deviceId)) throw new Error("Valid deviceId is required");
    const { pkh } = await verifyProof(env, body);
    const response = await registry(env).fetch("https://registry.internal/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deviceId, publicKeyHash: pkh })
    });
    if (!response.ok) return jsonResponse({ error: "device_identity_not_registered" }, 401);
    const access = await issueAccessToken(env.AUTH_HMAC_SECRET, deviceId, pkh);
    return jsonResponse({ deviceId, accessToken: access.token, accessTokenExpiresAt: access.expiresAt });
  }

  if (request.method === "GET" && url.pathname === "/v2/ws") {
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return jsonResponse({ error: "websocket_upgrade_required" }, 426);
    }
    const claims = await requireAccess(env, request);
    const deviceName = (url.searchParams.get("device_name") || "Dexk device").slice(0, 80);
    const platform = (url.searchParams.get("platform") || "unknown").slice(0, 20);
    const clientVersion = (url.searchParams.get("client_version") || "unknown").slice(0, 40);
    await registry(env).fetch("https://registry.internal/touch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deviceId: claims.sub, deviceName, platform })
    });
    const stub = env.DEVICE_HUB.get(env.DEVICE_HUB.idFromName(claims.sub));
    const headers = new Headers(request.headers);
    headers.set("x-dexk-device-id", claims.sub);
    headers.set("x-dexk-device-name", deviceName);
    headers.set("x-dexk-platform", platform);
    headers.set("x-dexk-client-version", clientVersion);
    return stub.fetch(new Request("https://device-hub.internal/connect", { method: "GET", headers }));
  }

  if (request.method === "POST" && url.pathname === "/v2/devices/presence") {
    await requireAccess(env, request);
    const body = await readJson<{ deviceIds: string[] }>(request);
    if (!Array.isArray(body.deviceIds) || body.deviceIds.length > 24) throw new Error("deviceIds must contain at most 24 IDs");
    const unique = [...new Set(body.deviceIds.map(normalizeDeviceId).filter(isValidDeviceId))];
    const entries = await Promise.all(unique.map(async (deviceId) => {
      const stub = env.DEVICE_HUB.get(env.DEVICE_HUB.idFromName(deviceId));
      const response = await stub.fetch("https://device-hub.internal/presence");
      return [deviceId, await response.json()] as const;
    }));
    return jsonResponse({ devices: Object.fromEntries(entries), checkedAt: Date.now() });
  }

  const updateMatch = url.pathname.match(/^\/v2\/updates\/(windows|mobile)\/(stable|beta)$/);
  if (request.method === "GET" && updateMatch) {
    const platform = updateMatch[1];
    const raw = platform === "windows" ? env.WINDOWS_UPDATE_MANIFEST : env.MOBILE_UPDATE_MANIFEST;
    if (!raw) return jsonResponse({ configured: false, platform, channel: updateMatch[2] });
    try {
      return jsonResponse({ configured: true, ...JSON.parse(raw) as Record<string, unknown> });
    } catch {
      return jsonResponse({ error: "invalid_update_manifest_configuration" }, 500);
    }
  }

  if (request.method === "GET" && url.pathname === "/v2/admin/stats") {
    const unauthorized = requireAdmin(env, request);
    if (unauthorized) return unauthorized;
    return registry(env).fetch("https://registry.internal/stats");
  }

  if (request.method === "GET" && url.pathname === "/v2/admin/monitor/snapshot") {
    const unauthorized = requireAdmin(env, request);
    if (unauthorized) return unauthorized;
    const query = new URLSearchParams();
    query.set("after", url.searchParams.get("after") || "0");
    query.set("limit", url.searchParams.get("limit") || "200");
    const response = await registry(env).fetch(`https://registry.internal/monitor-snapshot?${query.toString()}`);
    const data = await response.json() as Record<string, unknown>;
    return jsonResponse({ serviceName: name, serviceVersion: version, ...data }, response.status);
  }

  if (request.method === "POST" && url.pathname === "/v2/admin/monitor/clear") {
    const unauthorized = requireAdmin(env, request);
    if (unauthorized) return unauthorized;
    return registry(env).fetch("https://registry.internal/monitor-clear", { method: "POST" });
  }

  return jsonResponse({ error: "route_not_found" }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const allowedOrigins = parseCsv(env.CORS_ORIGINS);
    const cors = corsHeaders(request, allowedOrigins);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    try {
      const response = await handle(request, env);
      if (response.status === 101) return response;
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(cors)) headers.set(key, String(value));
      headers.set("x-content-type-options", "nosniff");
      headers.set("referrer-policy", "no-referrer");
      headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    } catch (error) {
      return jsonResponse({
        error: "request_failed",
        message: error instanceof Error ? error.message : "Unknown error"
      }, 400, cors);
    }
  }
};
