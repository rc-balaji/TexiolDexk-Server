import { DurableObject } from "cloudflare:workers";
import { jsonResponse, readJson } from "../http.js";
import { parseClientMessage } from "../protocol.js";
import type { Env, SocketAttachment } from "../types.js";

interface DeliveryRequest {
  envelope: Record<string, unknown>;
}

interface RateState {
  tokens: number;
  updatedAt: number;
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

  private async connect(request: Request): Promise<Response> {
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return jsonResponse({ error: "websocket_upgrade_required" }, 426);
    }

    const deviceId = request.headers.get("x-dexk-device-id") || "";
    const deviceName = (request.headers.get("x-dexk-device-name") || "Dexk device").slice(0, 80);
    const platform = (request.headers.get("x-dexk-platform") || "unknown") as SocketAttachment["platform"];

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    const attachment: SocketAttachment = {
      connectionId: crypto.randomUUID(),
      deviceId,
      deviceName,
      platform,
      connectedAt: Date.now()
    };

    server.serializeAttachment(attachment);
    this.ctx.acceptWebSocket(server);
    this.sockets.set(server, attachment);
    await this.ctx.storage.put("lastPresence", {
      deviceId,
      deviceName,
      platform,
      lastSeenAt: Date.now()
    });

    server.send(JSON.stringify({
      type: "server.ready",
      deviceId,
      connectionId: attachment.connectionId,
      serverTime: Date.now()
    }));

    return new Response(null, { status: 101, webSocket: client });
  }

  private async presence(): Promise<Response> {
    const stored = await this.ctx.storage.get<{ deviceId: string; deviceName: string; platform: string; lastSeenAt: number }>("lastPresence");
    return jsonResponse({
      online: this.ctx.getWebSockets().length > 0,
      connections: this.ctx.getWebSockets().length,
      deviceName: stored?.deviceName || null,
      platform: stored?.platform || null,
      lastSeenAt: stored?.lastSeenAt || null
    });
  }

  private async deliver(request: Request): Promise<Response> {
    const body = await readJson<DeliveryRequest>(request, 96 * 1024);
    const encoded = JSON.stringify(body.envelope);
    let delivered = 0;
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(encoded);
        delivered += 1;
      } catch {
        // Closing sockets are removed by webSocketClose.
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

    if (!this.consumeRateToken(attachment.connectionId)) {
      socket.send(JSON.stringify({ type: "server.error", code: "rate_limited" }));
      return;
    }

    if (typeof message !== "string") {
      socket.send(JSON.stringify({ type: "server.error", code: "binary_not_supported" }));
      return;
    }

    try {
      const parsed = parseClientMessage(message);
      await this.ctx.storage.put("lastPresence", {
        deviceId: attachment.deviceId,
        deviceName: attachment.deviceName,
        platform: attachment.platform,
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
      socket.send(JSON.stringify({
        type: "server.delivery",
        targetDeviceId,
        requestId: parsed.requestId || null,
        delivered: result.delivered || 0,
        online: Boolean(result.online),
        serverTime: Date.now()
      }));
    } catch (error) {
      socket.send(JSON.stringify({
        type: "server.error",
        code: "invalid_message",
        message: error instanceof Error ? error.message : "Unknown message error"
      }));
    }
  }

  async webSocketClose(socket: WebSocket, code: number, reason: string): Promise<void> {
    this.sockets.delete(socket);
    const attachment = socket.deserializeAttachment() as SocketAttachment | undefined;
    if (attachment) this.rates.delete(attachment.connectionId);
    socket.close(code, reason);
  }

  async webSocketError(socket: WebSocket): Promise<void> {
    this.sockets.delete(socket);
    const attachment = socket.deserializeAttachment() as SocketAttachment | undefined;
    if (attachment) this.rates.delete(attachment.connectionId);
  }

  private consumeRateToken(connectionId: string): boolean {
    const now = Date.now();
    const capacity = 80;
    const refillPerSecond = 40;
    const current = this.rates.get(connectionId) || { tokens: capacity, updatedAt: now };
    current.tokens = Math.min(capacity, current.tokens + ((now - current.updatedAt) / 1000) * refillPerSecond);
    current.updatedAt = now;
    if (current.tokens < 1) {
      this.rates.set(connectionId, current);
      return false;
    }
    current.tokens -= 1;
    this.rates.set(connectionId, current);
    return true;
  }
}
