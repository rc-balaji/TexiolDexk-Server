import { DurableObject } from "cloudflare:workers";
import { createRandomDeviceId, isValidDeviceId, normalizeDeviceId } from "../device-id.js";
import { jsonResponse, readJson } from "../http.js";
import type { DeviceRecord, Env, Platform } from "../types.js";

interface EnrollRequest {
  publicKey: string;
  publicKeyHash: string;
  deviceName: string;
  platform: Platform;
}

interface VerifyRequest {
  deviceId: string;
  publicKeyHash: string;
}

interface DeviceRow {
  device_id: string;
  public_key: string;
  public_key_hash: string;
  device_name: string;
  platform: Platform;
  created_at: number;
  last_seen_at: number;
  revoked: number;
}

function rowToRecord(row: DeviceRow): DeviceRecord {
  return {
    deviceId: row.device_id,
    publicKey: row.public_key,
    publicKeyHash: row.public_key_hash,
    deviceName: row.device_name,
    platform: row.platform,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    revoked: row.revoked === 1
  };
}

export class DeviceRegistry extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS devices (
          device_id TEXT PRIMARY KEY,
          public_key TEXT NOT NULL,
          public_key_hash TEXT NOT NULL UNIQUE,
          device_name TEXT NOT NULL,
          platform TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          last_seen_at INTEGER NOT NULL,
          revoked INTEGER NOT NULL DEFAULT 0
        )
      `);
      ctx.storage.sql.exec("CREATE INDEX IF NOT EXISTS idx_devices_last_seen ON devices(last_seen_at)");
      ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS used_challenges (
          nonce TEXT PRIMARY KEY,
          expires_at INTEGER NOT NULL
        )
      `);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (request.method === "POST" && url.pathname === "/enroll") return this.enroll(request);
      if (request.method === "POST" && url.pathname === "/verify") return this.verify(request);
      if (request.method === "POST" && url.pathname === "/touch") return this.touch(request);
      if (request.method === "POST" && url.pathname === "/consume-challenge") return this.consumeChallenge(request);
      if (request.method === "GET" && url.pathname === "/stats") return this.stats();
      return jsonResponse({ error: "registry_route_not_found" }, 404);
    } catch (error) {
      return jsonResponse({ error: "registry_error", message: error instanceof Error ? error.message : "Unknown error" }, 400);
    }
  }

  private async enroll(request: Request): Promise<Response> {
    const body = await readJson<EnrollRequest>(request);
    if (!body.publicKey || !body.publicKeyHash) throw new Error("publicKey and publicKeyHash are required");

    const name = body.deviceName.trim().slice(0, 80) || "Dexk device";
    const platform = body.platform || "unknown";
    const existing = Array.from(this.ctx.storage.sql.exec<DeviceRow>(
      "SELECT * FROM devices WHERE public_key_hash = ? LIMIT 1",
      body.publicKeyHash
    ));

    const now = Date.now();
    if (existing[0]) {
      this.ctx.storage.sql.exec(
        "UPDATE devices SET device_name = ?, platform = ?, last_seen_at = ? WHERE public_key_hash = ?",
        name,
        platform,
        now,
        body.publicKeyHash
      );
      return jsonResponse({ device: rowToRecord({ ...existing[0], device_name: name, platform, last_seen_at: now }) });
    }

    for (let attempt = 0; attempt < 32; attempt += 1) {
      const deviceId = createRandomDeviceId();
      const collision = Array.from(this.ctx.storage.sql.exec<{ count: number }>(
        "SELECT COUNT(*) AS count FROM devices WHERE device_id = ?",
        deviceId
      ));
      if ((collision[0]?.count || 0) > 0) continue;

      this.ctx.storage.sql.exec(
        "INSERT INTO devices (device_id, public_key, public_key_hash, device_name, platform, created_at, last_seen_at, revoked) VALUES (?, ?, ?, ?, ?, ?, ?, 0)",
        deviceId,
        body.publicKey,
        body.publicKeyHash,
        name,
        platform,
        now,
        now
      );
      const device: DeviceRecord = {
        deviceId,
        publicKey: body.publicKey,
        publicKeyHash: body.publicKeyHash,
        deviceName: name,
        platform,
        createdAt: now,
        lastSeenAt: now,
        revoked: false
      };
      return jsonResponse({ device }, 201);
    }

    throw new Error("Unable to allocate a unique Device ID");
  }

  private async verify(request: Request): Promise<Response> {
    const body = await readJson<VerifyRequest>(request);
    const deviceId = normalizeDeviceId(body.deviceId || "");
    if (!isValidDeviceId(deviceId)) return jsonResponse({ valid: false }, 404);

    const rows = Array.from(this.ctx.storage.sql.exec<DeviceRow>(
      "SELECT * FROM devices WHERE device_id = ? AND public_key_hash = ? LIMIT 1",
      deviceId,
      body.publicKeyHash
    ));
    const row = rows[0];
    if (!row || row.revoked === 1) return jsonResponse({ valid: false }, 404);
    return jsonResponse({ valid: true, device: rowToRecord(row) });
  }

  private async consumeChallenge(request: Request): Promise<Response> {
    const body = await readJson<{ nonce: string; expiresAt: number }>(request);
    if (!body.nonce || body.nonce.length > 128 || !Number.isFinite(body.expiresAt)) {
      throw new Error("Invalid challenge metadata");
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    this.ctx.storage.sql.exec("DELETE FROM used_challenges WHERE expires_at < ?", nowSeconds);
    const existing = Array.from(this.ctx.storage.sql.exec<{ nonce: string }>(
      "SELECT nonce FROM used_challenges WHERE nonce = ? LIMIT 1",
      body.nonce
    ));
    if (existing[0]) return jsonResponse({ consumed: false, reason: "replayed" }, 409);

    this.ctx.storage.sql.exec(
      "INSERT INTO used_challenges (nonce, expires_at) VALUES (?, ?)",
      body.nonce,
      body.expiresAt
    );
    return jsonResponse({ consumed: true });
  }

  private async touch(request: Request): Promise<Response> {
    const body = await readJson<{ deviceId: string; deviceName?: string; platform?: Platform }>(request);
    const deviceId = normalizeDeviceId(body.deviceId || "");
    if (!isValidDeviceId(deviceId)) throw new Error("Invalid Device ID");
    const name = body.deviceName?.trim().slice(0, 80);
    const platform = body.platform;
    this.ctx.storage.sql.exec(
      "UPDATE devices SET last_seen_at = ?, device_name = COALESCE(?, device_name), platform = COALESCE(?, platform) WHERE device_id = ?",
      Date.now(),
      name || null,
      platform || null,
      deviceId
    );
    return jsonResponse({ ok: true });
  }

  private stats(): Response {
    const total = Array.from(this.ctx.storage.sql.exec<{ count: number }>("SELECT COUNT(*) AS count FROM devices"))[0]?.count || 0;
    const activeDay = Array.from(this.ctx.storage.sql.exec<{ count: number }>(
      "SELECT COUNT(*) AS count FROM devices WHERE last_seen_at >= ?",
      Date.now() - 86_400_000
    ))[0]?.count || 0;
    return jsonResponse({ totalDevices: total, activeDevices24h: activeDay });
  }
}
