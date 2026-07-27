import test from 'node:test';
import assert from 'node:assert/strict';
import { createRandomDeviceId } from '../.test-build/device-id.js';
import { parseClientMessage } from '../.test-build/protocol.js';

test('accepts session cancellation and diagnostics', () => {
  const targetDeviceId = createRandomDeviceId();
  for (const type of ['session.cancel', 'diag.event']) {
    const parsed = parseClientMessage(JSON.stringify({ type, targetDeviceId, sessionId: 's1', payload: { stage: 'test' } }));
    assert.equal(parsed.type, type);
    assert.equal(parsed.targetDeviceId, targetDeviceId);
  }
});

test('rejects unsupported and malformed messages', () => {
  const targetDeviceId = createRandomDeviceId();
  assert.throws(() => parseClientMessage(JSON.stringify({ type: 'screen.frame', targetDeviceId })));
  assert.throws(() => parseClientMessage(JSON.stringify({ type: 'signal.offer', targetDeviceId: '123' })));
});
