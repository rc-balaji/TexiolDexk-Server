import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../src/durable/device-hub.ts', import.meta.url), 'utf8');

test('new connection replaces stale sockets for the same device identity', () => {
  assert.match(source, /existing\.close\(4001, "Replaced by newer Texiol connection"\)/);
});

test('signalling delivery selects one newest live socket instead of broadcasting', () => {
  assert.match(source, /sort\(\(a, b\) => \(b\.attachment\?\.connectedAt \|\| 0\) - \(a\.attachment\?\.connectedAt \|\| 0\)\)/);
  assert.match(source, /delivered = 1;\s*break;/);
  assert.doesNotMatch(source, /delivered \+= 1/);
});
