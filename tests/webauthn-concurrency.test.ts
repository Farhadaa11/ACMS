import { test } from "node:test";
import assert from "node:assert/strict";
import { generateChallenge, storeChallenge, consumeChallenge } from "../lib/webauthn/core";
import { db } from "../lib/db";

test("concurrent challenge consumption allows exactly one", async () => {
  const ch = generateChallenge();
  const row = await storeChallenge({ userId: null, type: "authentication", challenge: ch });
  const [a, b] = await Promise.all([consumeChallenge(row.id), consumeChallenge(row.id)]);
  const successes = [a, b].filter(Boolean).length;
  assert.equal(successes, 1);
  // cleanup
  await db.webAuthnChallenge.delete({ where: { id: row.id } }).catch(() => {});
});
