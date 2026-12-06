# ACMS Phase 4H — D-08/D-09 Final Security Verification

**Status:** READ-ONLY forensic verification. No code, tests, packages, schemas, migrations, environment files or infrastructure modified.

---

## D-08

| Check | Status | Notes |
|-------|--------|-------|
| Server-side factor usability | VERIFIED_SAFE | `countUsableFactors` runs server-side; checks active, not locked, verified contacts, MFA, face, non-revoked passkeys. |
| Disabled/expired/unverified/revoked/inaccessible excluded | VERIFIED_SAFE | Locked users return 0; unverified contacts not counted; revoked passkeys excluded. |
| Concurrent removal safety | PARTIALLY_VERIFIED | Removal wrapped in `$transaction` with recompute + conditional `updateMany`; SQLite default isolation. Not load-tested. |
| Ownership/authorization | VERIFIED_SAFE | Session required; credential ownership verified inside transaction. |
| Audit events | VERIFIED_SAFE | `WEBAUTHN_CREDENTIAL_REMOVED` recorded after successful removal. |

## D-09

| Check | Status | Notes |
|-------|--------|-------|
| Atomicity | VERIFIED_SAFE | Passkey revocation in same `$transaction` as password reset + session revocation. |
| Concurrent auth cannot issue session | VERIFIED_SAFE | `authenticate/finish` re-checks `revokedAt` after verification, before session issuance. |
| Credential validity timing | VERIFIED_SAFE | Revocation check occurs immediately before `afterFactors`. |
| Race safety | PARTIALLY_VERIFIED | Guard present; not load-tested. |
| Web/mobile session revocation | VERIFIED_SAFE | `sessionVersion` incremented + mobile sessions revoked in transaction. |

## Test quality
- Real DB tests: `tests/webauthn-concurrency.test.ts` (Promise.all) exercises actual atomic consumption.
- Route-handler tests: none for D-08/D-09.
- Commands/results: `npx tsc --noEmit` pass; `npx tsx --test tests/webauthn-core.test.ts tests/webauthn-concurrency.test.ts` pass 2.

## Scope
- D-03 unimplemented (VERIFIED_SAFE).
- No Android, production, DNS or infrastructure changes (VERIFIED_SAFE).

No code or configuration was modified. Stop and wait for owner.
