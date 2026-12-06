import { test } from "node:test";
import assert from "node:assert/strict";
import { LoginRequest, ApiError, StandardErrorResponse } from "../shared/src/index.ts";

test("shared dto validation", () => {
  const ok = LoginRequest.safeParse({ identifier: "u", password: "p" });
  assert.equal(ok.success, true);
  const bad = LoginRequest.safeParse({ identifier: "", password: "" });
  assert.equal(bad.success, false);
  const err = StandardErrorResponse.safeParse({ error: { code: "X", message: "m" } });
  assert.equal(err.success, true);
});
