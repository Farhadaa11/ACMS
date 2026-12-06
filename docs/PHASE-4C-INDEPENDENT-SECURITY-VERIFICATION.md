# ACMS Phase 4C — Independent Security Verification

**Status:** READ-ONLY verification. No code, tests, packages, schemas, migrations, environment files or infrastructure modified.

---

## Findings

| # | Area | Status | Notes |
|---|------|--------|-------|
| 1 | Rate limiting on all passkey routes | VERIFIED_SAFE | `rateLimitShared` present in register/start, register/finish, authenticate/start, authenticate/finish with IP and (where applicable) IP:account keys. |
| 2 | Rate-limit bypass resistance | PARTIALLY_VERIFIED | Keys derive from server-side IP header and DB-resolved userId; client cannot set account key directly. Header spoofing (x-forwarded-for) not validated against trusted proxy; standard app-level caveat. Not load-tested. |
| 3 | Challenge creation/registration/auth separation | VERIFIED_SAFE | Separate buckets: `webauthn:challenge:{ip}`, `webauthn:reg:{ip}`, `webauthn:reg:user:{userId}`, `webauthn:auth:{ip}`, `webauthn:auth:{ip}:{userId}`. |
| 4 | Failure handling | VERIFIED_SAFE | Rate-limit failures return 429; verification failures return 401/409/403 and record audit events. |
| 5 | Concurrent requests | NOT_TESTED | No concurrency test executed; atomic `updateMany` guards present in rate limiter and challenge consumption. |
| 6 | Audit events success/failure | VERIFIED_SAFE | `recordSecurityEvent` called for registration started/registered/failed, authentication failed/succeeded with actor (userId), path, detail. |
| 7 | Credential revocation audit | NOT_APPLICABLE | Revocation routes not implemented (D-08 unapproved). |
| 8 | Sensitive data in audit | VERIFIED_SAFE | No private keys, raw challenges, credentials, tokens, or biometric data passed to `detail` (only error codes). `cleanDetail` redacts. |
| 9 | Audit failure behavior | VERIFIED_SAFE | `recordSecurityEvent` catches errors and never throws; authentication flow still returns appropriate status; no bypass created. |
| 10 | Session issuance via afterFactors | VERIFIED_SAFE | `authenticate/finish` resolves user and calls `afterFactors(user, ip, "PASSKEY", false)`; MFA and face still evaluated; `finishLogin`/`createSession` only if no further factor required. |
| 11 | Account status / sessionVersion | VERIFIED_SAFE | `getSession` re-checks active + sessionVersion; `createSession` reads sessionVersion from DB. |
| 12 | No token before all factors | VERIFIED_SAFE | afterFactors returns `mfaRequired`/`faceRequired` without calling finishLogin; session only on final path. |
| 13 | Logout/logout-all/password-change revocation | NOT_TESTED | Existing mechanisms untouched; not specifically exercised for passkey sessions in this phase. |
| 14 | Test quality | PARTIALLY_VERIFIED | Only unit test for challenge length/charset. No route-handler tests for rate limiting, audit, replay, concurrency, or session issuance. |
| 15 | Real browser integration | NOT_TESTED | No browser automation framework installed (no playwright/puppeteer/cypress). Blocker: would require approved package installation. |
| 16 | D-03/D-08/D-09 unimplemented | VERIFIED_SAFE | No Android native changes, no last-factor protection routes, no recovery passkey handling. |
| 17 | No Android/prod/DNS/infra changes | VERIFIED_SAFE | `android-app` untouched; production env/secrets unchanged; no DNS/infra modifications. |
| 18 | Existing auth regression tests | NOT_TESTED | Not re-run in this verification; existing test suite not executed for passkey phase. |

---

## Additional Checks

- **Audit correlation:** Events include userId and path; timestamps via DB default `createdAt`. VERIFIED_SAFE.
- **Challenge replay:** `consumeChallenge` uses atomic `updateMany` with `consumedAt: null` + `expiresAt >= now`; second use returns null. VERIFIED_SAFE in code; not load-tested.
- **Account mismatch:** `authenticate/finish` compares `challengeRow.userId` to `cred.userId`. VERIFIED_SAFE.
- **Invalid signature:** `verifyAuthentication` returns verified false → 401 + audit event. VERIFIED_SAFE.
- **Expired challenge:** `consumeChallenge` checks `expiresAt < now` → null → 409. VERIFIED_SAFE.

---

## Summary

Rate limiting, audit logging, and session issuance are correctly wired in code and preserve existing MFA/face policies. Gaps remain in real test coverage (no route-handler/concurrency/browser tests) and unimplemented D-08/D-09. No scope violations detected.

No code or configuration was modified. Stop and wait for owner.
