import test from "node:test";
import assert from "node:assert/strict";
import {
  createRandomDeviceId,
  formatDeviceId,
  isValidDeviceId,
  luhnCheckDigit,
  normalizeDeviceId
} from "../.test-build/device-id.js";

test("device IDs are 12 digits with a valid Luhn check digit", () => {
  for (let i = 0; i < 100; i += 1) {
    const id = createRandomDeviceId();
    assert.match(id, /^\d{12}$/);
    assert.equal(isValidDeviceId(id), true);
  }
});

test("device IDs accept spaces and dashes", () => {
  const id = createRandomDeviceId();
  const formatted = formatDeviceId(id);
  assert.equal(normalizeDeviceId(formatted), id);
  assert.equal(isValidDeviceId(`DEXK-${formatted.replaceAll(" ", "-")}`), true);
});

test("a changed final digit is rejected", () => {
  const id = createRandomDeviceId();
  const changed = `${id.slice(0, -1)}${(Number(id.at(-1)) + 1) % 10}`;
  assert.equal(isValidDeviceId(changed), false);
});

test("known body produces its expected check digit", () => {
  assert.equal(luhnCheckDigit("12345678901"), 5);
});
