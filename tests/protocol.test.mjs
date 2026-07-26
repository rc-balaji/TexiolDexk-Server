import test from "node:test";
import assert from "node:assert/strict";
import { createRandomDeviceId } from "../.test-build/device-id.js";
import { parseClientMessage } from "../.test-build/protocol.js";

test("session request is normalized", () => {
  const id = createRandomDeviceId();
  const parsed = parseClientMessage(JSON.stringify({
    type: "session.request",
    targetDeviceId: id.replace(/(\d{3})/g, "$1 "),
    requestId: "req-1",
    payload: { mode: "control" }
  }));
  assert.equal(parsed.targetDeviceId, id);
});

test("unknown message types are rejected", () => {
  assert.throws(() => parseClientMessage(JSON.stringify({ type: "shell.execute" })));
});

test("binary-sized JSON flood is rejected", () => {
  const id = createRandomDeviceId();
  assert.throws(() => parseClientMessage(JSON.stringify({
    type: "signal.offer",
    targetDeviceId: id,
    payload: "x".repeat(70_000)
  })));
});
