import { DurableObject } from "cloudflare:workers";
import { jsonResponse, readJson } from "../http.js";
import { parseClientMessage } from "../protocol.js";
import type { Env, MonitorEventInput, SocketAttachment } from "../types.js";

interface DeliveryRequest {
  envelope: Record<string, unknown>;
}

interface RateState {
  tokens: number;
  updatedAt: number;
}

interface SafeDiagnostic {
  role?: string;
  stage?: string;
  message?: string;
  reason?: string;
  errorCode?: number | string;
  errorText?: string;
  transport?: string;
  rtc?: Record<string, string>;
  channels?: Record<string, string>;
  candidateCounts?: unknown;
  lanCandidateCount?: number;
  protocolVersion?: number;
  frameTransport?: Record<string, number | string | boolean>;
  metrics?: Record<string, number | string | boolean>;
}

function safeString(value: unknown, max = 180): string {
  return String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[ip]")
    .replace(/\b(?:[a-f0-9]{0,4}:){2,}[a-f0-9:]{0,4}\b/gi, "[ip]")
    .replace(/\b(?:stun|stuns|turn|turns):\S+/gi, "[ice-server]")
    .slice(0, max);
}

function safeDiagnostic(payload: unknown): SafeDiagnostic {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return {};
  const input = payload as Record<string, unknown>;
  const result: SafeDiagnostic = {};
  for (const key of ["role", "stage", "message", "reason", "errorText", "transport"] as const) {
    if (input[key] !== undefined) result[key] = safeString(input[key], key === "message" ? 240 : 140);
  }
  if (typeof input.errorCode === "number" || typeof input.errorCode === "string") {
    result.errorCode = typeof input.errorCode === "number" ? input.errorCode : safeString(input.errorCode, 40);
  }
  if (Number.isFinite(input.lanCandidateCount)) result.lanCandidateCount = Number(input.lanCandidateCount);
  if (Number.isFinite(input.protocolVersion)) result.protocolVersion = Number(input.protocolVersion);

  const scalarKeys = ["seq", "width", "height", "bytes", "chunks", "received", "count", "totalBytes", "bytesReceived", "messageBytes", "lastSeq", "lastFrameBytes", "attempt", "candidateCount", "delivered", "responseToOfferMs", "offerToAnswerMs", "online"] as const;
  const metrics: Record<string, number | string | boolean> = {};
  for (const key of scalarKeys) {
    const value = input[key];
    if (typeof value === "boolean") metrics[key] = value;
    else if (Number.isFinite(value)) metrics[key] = Math.max(0, Math.trunc(Number(value)));
    else if (typeof value === "string" && value.length <= 80) metrics[key] = safeString(value, 80);
  }
  if (Object.keys(metrics).length) result.metrics = metrics;

  const frameTransport = input.frameTransport;
  if (frameTransport && typeof frameTransport === "object" && !Array.isArray(frameTransport)) {
    const clean: Record<string, number | string | boolean> = {};
    for (const [name, raw] of Object.entries(frameTransport as Record<string, unknown>).slice(0, 16)) {
      const key = safeString(name, 50);
      if (typeof raw === "boolean") clean[key] = raw;
      else if (Number.isFinite(raw)) clean[key] = Math.max(0, Math.trunc(Number(raw)));
      else if (typeof raw === "string") clean[key] = safeString(raw, 80);
    }
    if (Object.keys(clean).length) result.frameTransport = clean;
  }

  for (const key of ["rtc", "channels"] as const) {
    const value = input[key];
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const clean: Record<string, string> = {};
    for (const [name, state] of Object.entries(value as Record<string, unknown>).slice(0, 12)) {
      clean[safeString(name, 50)] = safeString(state, 80);
    }
    result[key] = clean;
  }

  const counts = input.candidateCounts;
  if (counts && typeof counts === "object" && !Array.isArray(counts)) {
    // Candidate *types and counts* are useful for diagnostics. Raw candidates/IPs are never copied.
    const cleanSide = (value: unknown): Record<string, number> => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return {};
      const out: Record<string, number> = {};
      for (const kind of ["host", "srflx", "prflx", "relay", "unknown"]) {
        const count = Number((value as Record<string, unknown>)[kind]);
        if (Number.isFinite(count)) out[kind] = Math.max(0, Math.trunc(count));
      }
      return out;
    };
    const record = counts as Record<string, unknown>;
    result.candidateCounts = { local: cleanSide(record.local), remote: cleanSide(record.remote) };
  }
  return result;
}

function categoryFor(type: string): string {
  if (type.startsWith("session.")) return "session";
  if (type.startsWith("signal.")) return "webrtc";
  if (type === "diag.event") return "diagnostic";
  if (type.startsWith("relay.")) return "relay";
  if (type.startsWith("control.")) return "control";
  return "signal";
}

export class DeviceHub extends DurableObject<Env> {
  private readonly sockets = new Map<WebSocket, SocketAttachment>();
  private readonly rates = new Map<string, RateState>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    for (const socket of ctx.getWebSockets()) {
      const attachment = socket.deserializeAttachment() as SocketAttachment | undefined;
      if (attachment) this.sockets.set(socket, attachment);
    }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (request.method === "GET" && url.pathname === "/connect") return this.connect(request);
      if (request.method === "GET" && url.pathname === "/presence") return this.presence();
      if (request.method === "POST" && url.pathname === "/deliver") return this.deliver(request);
      return jsonResponse({ error: "device_hub_route_not_found" }, 404);
    } catch (error) {
      return jsonResponse({ error: "device_hub_error", message: error instanceof Error ? error.message : "Unknown error" }, 400);
    }
  }

  private registry(): DurableObjectStub {
    return this.env.DEVICE_REGISTRY.get(this.env.DEVICE_REGISTRY.idFromName("global-device-registry-v2"));
  }

  private async monitor(event: MonitorEventInput): Promise<void> {
    try {
      await this.registry().fetch("https://registry.internal/monitor-event", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(event)
      });
    } catch {
      // Monitoring must never interrupt signalling.
    }
  }

  private async connect(request: Request): Promise<Response> {
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return jsonResponse({ error: "websocket_upgrade_required" }, 426);
    }

    const deviceId = request.headers.get("x-dexk-device-id") || "";
    const deviceName = (request.headers.get("x-dexk-device-name") || "Dexk device").slice(0, 80);
    const platform = (request.headers.get("x-dexk-platform") || "unknown") as SocketAttachment["platform"];
    const clientVersion = safeString(request.headers.get("x-dexk-client-version") || "unknown", 40);
    // A Texiol device identity owns one signalling connection. Closing older
    // sockets prevents stale tray processes or fast reconnects from receiving
    // session responses intended for the current controller instance.
    const existingSockets = this.ctx.getWebSockets();
    for (const existing of existingSockets) {
      try { existing.close(4001, "Replaced by newer Texiol connection"); } catch { /* already closing */ }
      this.sockets.delete(existing);
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    const attachment: SocketAttachment = {
      connectionId: crypto.randomUUID(),
      deviceId,
      deviceName,
      platform,
      clientVersion,
      connectedAt: Date.now()
    };
    server.serializeAttachment(attachment);
    this.ctx.acceptWebSocket(server);
    this.sockets.set(server, attachment);
    await this.ctx.storage.put("lastPresence", {
      deviceId,
      deviceName,
      platform,
      clientVersion,
      lastSeenAt: Date.now()
    });

    server.send(JSON.stringify({
      type: "server.ready",
      deviceId,
      connectionId: attachment.connectionId,
      serverTime: Date.now()
    }));
    await this.monitor({
      category: "connection",
      type: "socket.connected",
      source: deviceId,
      status: "online",
      detail: { platform, clientVersion, replacedConnections: existingSockets.length },
      connectionDelta: 1
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  private async presence(): Promise<Response> {
    const stored = await this.ctx.storage.get<{
      deviceId: string;
      deviceName: string;
      platform: string;
      clientVersion?: string;
      lastSeenAt: number;
    }>("lastPresence");
    return jsonResponse({
      online: this.ctx.getWebSockets().length > 0,
      connections: this.ctx.getWebSockets().length,
      deviceName: stored?.deviceName || null,
      platform: stored?.platform || null,
      clientVersion: stored?.clientVersion || null,
      lastSeenAt: stored?.lastSeenAt || null
    });
  }

  private async deliver(request: Request): Promise<Response> {
    const body = await readJson<DeliveryRequest>(request, 96 * 1024);
    const encoded = JSON.stringify(body.envelope);
    let delivered = 0;
    // Deliver to the newest live connection only. Older sockets may remain in
    // Cloudflare's hibernation list briefly after a reconnect; broadcasting to
    // all of them caused accepted session responses to disappear into stale
    // controller instances.
    const sockets = this.ctx.getWebSockets()
      .map((socket) => ({
        socket,
        attachment: (socket.deserializeAttachment() || this.sockets.get(socket)) as SocketAttachment | undefined
      }))
      .sort((a, b) => (b.attachment?.connectedAt || 0) - (a.attachment?.connectedAt || 0));
    for (const entry of sockets) {
      try {
        entry.socket.send(encoded);
        delivered = 1;
        break;
      } catch {
        this.sockets.delete(entry.socket);
        try { entry.socket.close(1011, "Stale signalling connection"); } catch { /* already closed */ }
      }
    }
    return jsonResponse({ delivered, online: delivered > 0 });
  }

  async webSocketMessage(socket: WebSocket, message: ArrayBuffer | string): Promise<void> {
    const attachment = (socket.deserializeAttachment() || this.sockets.get(socket)) as SocketAttachment | undefined;
    if (!attachment) {
      socket.close(1011, "Missing connection state");
      return;
    }

    if (typeof message !== "string") {
      socket.send(JSON.stringify({ type: "server.error", code: "binary_not_supported" }));
      return;
    }

    try {
      const parsed = parseClientMessage(message);
      if (!this.consumeRateToken(attachment.connectionId, parsed.type)) {
        socket.send(JSON.stringify({ type: "server.error", code: "rate_limited" }));
        await this.monitor({ category: "error", type: "socket.rate_limited", source: attachment.deviceId, status: "error", detail: { messageType: parsed.type } });
        return;
      }
      await this.ctx.storage.put("lastPresence", {
        deviceId: attachment.deviceId,
        deviceName: attachment.deviceName,
        platform: attachment.platform,
        clientVersion: attachment.clientVersion,
        lastSeenAt: Date.now()
      });
      if (parsed.type === "presence.ping") {
        socket.send(JSON.stringify({ type: "presence.pong", serverTime: Date.now() }));
        return;
      }

      const targetDeviceId = parsed.targetDeviceId!;
      const envelope = {
        v: 2,
        type: parsed.type,
        fromDeviceId: attachment.deviceId,
        fromDeviceName: attachment.deviceName,
        requestId: parsed.requestId || null,
        sessionId: parsed.sessionId || null,
        payload: parsed.payload ?? null,
        sentAt: Date.now()
      };
      const targetId = this.env.DEVICE_HUB.idFromName(targetDeviceId);
      const target = this.env.DEVICE_HUB.get(targetId);
      const response = await target.fetch("https://device-hub.internal/deliver", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ envelope })
      });
      const result = await response.json() as { delivered?: number; online?: boolean };
      const delivered = result.delivered || 0;
      if (parsed.type !== "relay.frame") {
        socket.send(JSON.stringify({
          type: "server.delivery",
          messageType: parsed.type,
          targetDeviceId,
          requestId: parsed.requestId || null,
          sessionId: parsed.sessionId || null,
          delivered,
          online: Boolean(result.online),
          serverTime: Date.now()
        }));
      }

      if (parsed.type === "relay.frame") return;

      const detail = parsed.type === "diag.event"
        ? safeDiagnostic(parsed.payload)
        : {
            sourcePlatform: attachment.platform,
            sourceVersion: attachment.clientVersion || "unknown",
            delivered
          };
      const diagnosticStage = parsed.type === "diag.event" && detail && typeof detail === "object" && "stage" in detail
        ? safeString((detail as SafeDiagnostic).stage, 80).toLowerCase().replace(/[^a-z0-9._-]+/g, "-")
        : "";
      const monitorType = diagnosticStage ? `diag.${diagnosticStage}` : parsed.type;
      const monitorEvent: MonitorEventInput = {
        category: categoryFor(parsed.type),
        type: monitorType,
        source: attachment.deviceId,
        target: targetDeviceId,
        status: delivered > 0 ? "delivered" : "target_offline",
        detail
      };
      if (parsed.sessionId) monitorEvent.sessionId = parsed.sessionId;
      if (parsed.requestId) monitorEvent.requestId = parsed.requestId;
      await this.monitor(monitorEvent);
    } catch (error) {
      socket.send(JSON.stringify({
        type: "server.error",
        code: "invalid_message",
        message: error instanceof Error ? error.message : "Unknown message error"
      }));
      await this.monitor({
        category: "error",
        type: "socket.invalid_message",
        source: attachment.deviceId,
        status: "error",
        detail: { message: error instanceof Error ? safeString(error.message, 180) : "Unknown message error" }
      });
    }
  }

  async webSocketClose(socket: WebSocket, code: number, reason: string): Promise<void> {
    this.sockets.delete(socket);
    const attachment = socket.deserializeAttachment() as SocketAttachment | undefined;
    if (attachment) {
      this.rates.delete(attachment.connectionId + ":signal");
      this.rates.delete(attachment.connectionId + ":relay");
      await this.monitor({
        category: "connection",
        type: "socket.closed",
        source: attachment.deviceId,
        status: "offline",
        detail: { code, reason: safeString(reason, 120), durationMs: Math.max(0, Date.now() - attachment.connectedAt) },
        connectionDelta: -1
      });
    }
    socket.close(code, reason);
  }

  async webSocketError(socket: WebSocket): Promise<void> {
    this.sockets.delete(socket);
    const attachment = socket.deserializeAttachment() as SocketAttachment | undefined;
    if (attachment) {
      this.rates.delete(attachment.connectionId + ":signal");
      this.rates.delete(attachment.connectionId + ":relay");
      await this.monitor({
        category: "error",
        type: "socket.error",
        source: attachment.deviceId,
        status: "error",
        detail: { durationMs: Math.max(0, Date.now() - attachment.connectedAt) },
        connectionDelta: -1
      });
    }
  }

  private consumeRateToken(connectionId: string, messageType = "signal"): boolean {
    const now = Date.now();
    const relayFrame = messageType === "relay.frame";
    const capacity = relayFrame ? 180 : 100;
    const refillPerSecond = relayFrame ? 90 : 50;
    const rateKey = connectionId + (relayFrame ? ":relay" : ":signal");
    const current = this.rates.get(rateKey) || { tokens: capacity, updatedAt: now };
    current.tokens = Math.min(capacity, current.tokens + ((now - current.updatedAt) / 1000) * refillPerSecond);
    current.updatedAt = now;
    if (current.tokens < 1) {
      this.rates.set(rateKey, current);
      return false;
    }
    current.tokens -= 1;
    this.rates.set(rateKey, current);
    return true;
  }
}
