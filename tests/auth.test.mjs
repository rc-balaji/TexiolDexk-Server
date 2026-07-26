import test from "node:test";
import assert from "node:assert/strict";
import { issueAccessToken, issueChallenge, verifyToken } from "../.test-build/auth.js";

const secret = "unit-test-secret-that-is-definitely-longer-than-thirty-two-characters";

test("challenge token can be verified", async () => {
  const publicKey = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  const challenge = await issueChallenge(secret, publicKey, 60);
  const claims = await verifyToken(secret, challenge.token, "dexk-challenge");
  assert.equal(claims.typ, "dexk-challenge");
  assert.equal(claims.v, 2);
});

test("access token carries the device ID", async () => {
  const access = await issueAccessToken(secret, "123456789015", "pkh-test", 60);
  const claims = await verifyToken(secret, access.token, "dexk-access");
  assert.equal(claims.sub, "123456789015");
});

test("tampered token is rejected", async () => {
  const access = await issueAccessToken(secret, "123456789015", "pkh-test", 60);
  await assert.rejects(() => verifyToken(secret, `${access.token}x`, "dexk-access"));
});
