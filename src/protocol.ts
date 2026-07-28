import { isValidDeviceId, normalizeDeviceId } from "./device-id.js";

export const CLIENT_MESSAGE_TYPES = new Set([
  "session.request",
  "session.response",
  "session.cancel",
  "session.close",
  "signal.offer",
  "signal.answer",
  "signal.ice",
  "relay.start",
  "relay.ready",
  "relay.control",
  "relay.frame",
  "diag.event",
  "control.notice",
  "presence.ping"
]);

export interface ClientSignalMessage {
  type: string;
  targetDeviceId?: string;
  requestId?: string;
  sessionId?: string;
  payload?: unknown;
}

function normalizeOptionalCorrelationId(
  message: Record<string, unknown>,
  field: "requestId" | "sessionId"
): void {
  const candidate = message[field];

  // v2.1.0 clients serialized absent optional IDs as JSON null. Treat null and
  // an empty string as omitted so old clients remain wire-compatible.
  if (candidate === undefined || candidate === null || candidate === "") {
    delete message[field];
    return;
  }

  if (typeof candidate !== "string" || candidate.length > 128) {
    throw new Error(`${field} must be a string of at most 128 characters`);
  }
}

export function parseClientMessage(raw: string, maxBytes = 64 * 1024): ClientSignalMessage {
  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
    throw new Error("Message exceeds size limit");
  }

  const value = JSON.parse(raw) as unknown;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Message must be a JSON object");
  }

  const message = value as Record<string, unknown>;
  if (typeof message.type !== "string" || !CLIENT_MESSAGE_TYPES.has(message.type)) {
    throw new Error("Unsupported message type");
  }

  if (message.type !== "presence.ping") {
    if (typeof message.targetDeviceId !== "string") {
      throw new Error("targetDeviceId is required");
    }
    const normalized = normalizeDeviceId(message.targetDeviceId);
    if (!isValidDeviceId(normalized)) {
      throw new Error("Invalid targetDeviceId");
    }
    message.targetDeviceId = normalized;
  }

  normalizeOptionalCorrelationId(message, "requestId");
  normalizeOptionalCorrelationId(message, "sessionId");

  return message as unknown as ClientSignalMessage;
}
