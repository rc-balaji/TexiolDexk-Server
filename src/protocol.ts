import { isValidDeviceId, normalizeDeviceId } from "./device-id.js";

export const CLIENT_MESSAGE_TYPES = new Set([
  "session.request",
  "session.response",
  "session.close",
  "signal.offer",
  "signal.answer",
  "signal.ice",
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

export function parseClientMessage(raw: string, maxBytes = 64 * 1024): ClientSignalMessage {
  if (new TextEncoder().encode(raw).byteLength > maxBytes) throw new Error("Message exceeds size limit");

  const value = JSON.parse(raw) as unknown;
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Message must be a JSON object");

  const message = value as Record<string, unknown>;
  if (typeof message.type !== "string" || !CLIENT_MESSAGE_TYPES.has(message.type)) throw new Error("Unsupported message type");

  if (message.type !== "presence.ping") {
    if (typeof message.targetDeviceId !== "string") throw new Error("targetDeviceId is required");
    const normalized = normalizeDeviceId(message.targetDeviceId);
    if (!isValidDeviceId(normalized)) throw new Error("Invalid targetDeviceId");
    message.targetDeviceId = normalized;
  }

  for (const field of ["requestId", "sessionId"] as const) {
    const candidate = message[field];
    if (candidate !== undefined && (typeof candidate !== "string" || candidate.length > 128)) {
      throw new Error(`${field} must be a string of at most 128 characters`);
    }
  }

  return message as unknown as ClientSignalMessage;
}
