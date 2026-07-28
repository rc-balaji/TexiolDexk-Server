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

test('accepts null optional correlation IDs from v2.1.0 clients', () => {
  const targetDeviceId = createRandomDeviceId();
  const parsed = parseClientMessage(JSON.stringify({
    type: 'signal.answer',
    targetDeviceId,
    requestId: null,
    sessionId: '26a837b8-8f8a-4c22-95bc-cfa8bb09a547',
    payload: { description: { type: 'answer', sdp: 'v=0' } }
  }));

  assert.equal(parsed.type, 'signal.answer');
  assert.equal(parsed.requestId, undefined);
  assert.equal(parsed.sessionId, '26a837b8-8f8a-4c22-95bc-cfa8bb09a547');
});

test('accepts null requestId for ICE candidates instead of rejecting the host reply', () => {
  const targetDeviceId = createRandomDeviceId();
  const parsed = parseClientMessage(JSON.stringify({
    type: 'signal.ice',
    targetDeviceId,
    requestId: null,
    sessionId: 'session-1',
    payload: { candidate: null, end: true }
  }));

  assert.equal(parsed.requestId, undefined);
  assert.equal(parsed.sessionId, 'session-1');
});

test('rejects unsupported, malformed and oversized messages', () => {
  const targetDeviceId = createRandomDeviceId();
  assert.throws(() => parseClientMessage(JSON.stringify({ type: 'screen.frame', targetDeviceId })));
  assert.throws(() => parseClientMessage(JSON.stringify({ type: 'signal.offer', targetDeviceId: '123' })));
  assert.throws(() => parseClientMessage(JSON.stringify({
    type: 'signal.offer',
    targetDeviceId,
    requestId: 'x'.repeat(129)
  })));
});

test('accepts Showcase Relay control and chunk messages within the signalling limit', () => {
  const targetDeviceId = createRandomDeviceId();
  const start = parseClientMessage(JSON.stringify({
    type: 'relay.start', targetDeviceId, sessionId: 'relay-session', payload: { protocolVersion: 6 }
  }));
  assert.equal(start.type, 'relay.start');
  const frame = parseClientMessage(JSON.stringify({
    type: 'relay.frame', targetDeviceId, sessionId: 'relay-session', payload: { data: 'A'.repeat(44_000) }
  }));
  assert.equal(frame.type, 'relay.frame');
});
