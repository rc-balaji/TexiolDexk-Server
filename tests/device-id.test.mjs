import test from 'node:test';
import assert from 'node:assert/strict';
import { createRandomDeviceId, formatDeviceId, isValidDeviceId, normalizeDeviceId } from '../.test-build/device-id.js';

test('generated device IDs are valid and formatted', () => {
  for (let i = 0; i < 100; i += 1) {
    const id = createRandomDeviceId();
    assert.equal(id.length, 12);
    assert.equal(isValidDeviceId(id), true);
    assert.match(formatDeviceId(id), /^\d{3} \d{3} \d{3} \d{3}$/);
  }
});

test('normalization removes separators and rejects bad checksum', () => {
  const valid = createRandomDeviceId();
  assert.equal(normalizeDeviceId(formatDeviceId(valid)), valid);
  const last = valid.endsWith('9') ? '0' : String(Number(valid.at(-1)) + 1);
  assert.equal(isValidDeviceId(valid.slice(0, -1) + last), false);
});
