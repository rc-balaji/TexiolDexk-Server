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

test('Showcase Relay frame chunks use a dedicated rate bucket without per-chunk acknowledgements or monitor events', () => {
  assert.match(source, /const relayFrame = messageType === "relay\.frame"/);
  assert.match(source, /const capacity = relayFrame \? 180 : 100/);
  assert.match(source, /if \(parsed\.type !== "relay\.frame"\)/);
  assert.match(source, /if \(parsed\.type === "relay\.frame"\) return;/);
});
