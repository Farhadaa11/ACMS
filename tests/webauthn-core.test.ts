import { test } from "node:test";
import assert from "node:assert/strict";
import { generateChallenge } from "../lib/webauthn/core";

test("webauthn challenge is 32 bytes base64url", () => {
  const c = generateChallenge();
  assert.equal(c.length, 43);
  assert.match(c, /^[A-Za-z0-9_-]+$/);
});
