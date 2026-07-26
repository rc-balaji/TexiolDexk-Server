import { issueAccessToken, issueChallenge, publicKeyHash, verifyEd25519Proof, verifyToken } from "./auth.js";
import { isValidDeviceId, normalizeDeviceId } from "./device-id.js";
import { bearerToken, corsHeaders, jsonResponse, parseCsv, readJson } from "./http.js";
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

function registry(env: Env): DurableObjectStub {
  return env.DEVICE_REGISTRY.get(env.DEVICE_REGISTRY.idFromName("global-device-registry-v2"));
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

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);

  if (request.method === "GET" && url.pathname === "/") {
    return jsonResponse({
      product: env.SERVICE_NAME || "Texiol Dexk Server",
      version: env.SERVICE_VERSION || "2.0.1",
      status: "ok",
      documentation: "/v2"
    });
  }

  if (request.method === "GET" && url.pathname === "/health") {
    return jsonResponse({ status: "ok", version: env.SERVICE_VERSION || "2.0.1", time: new Date().toISOString() });
  }

  if (request.method === "GET" && url.pathname === "/v2") {
    return jsonResponse({
      apiVersion: 2,
      endpoints: {
        challenge: "POST /v2/auth/challenge",
        enroll: "POST /v2/devices/enroll",
        session: "POST /v2/auth/session",
        socket: "GET /v2/ws?access_token=...",
        presence: "POST /v2/devices/presence",
        bootstrap: "GET /v2/bootstrap"
      }
    });
  }

  if (request.method === "GET" && url.pathname === "/v2/bootstrap") {
    return jsonResponse({
      apiVersion: 2,
      serviceVersion: env.SERVICE_VERSION || "2.0.1",
      websocketPath: "/v2/ws",
      stunUrls: parseCsv(env.STUN_URLS),
      turnEnabled: false,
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
    const admin = request.headers.get("x-admin-token");
    if (!admin || admin !== env.ADMIN_TOKEN) return jsonResponse({ error: "unauthorized" }, 401);
    const response = await registry(env).fetch("https://registry.internal/stats");
    return response;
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
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    } catch (error) {
      return jsonResponse({
        error: "request_failed",
        message: error instanceof Error ? error.message : "Unknown error"
      }, 400, cors);
    }
  }
};
