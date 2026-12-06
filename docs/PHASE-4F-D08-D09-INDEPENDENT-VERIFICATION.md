# ACMS Phase 4F — D-08/D-09 Independent Verification

**Status:** READ-ONLY forensic verification. No code, tests, packages, schemas, migrations, environment files or infrastructure modified.

---

## D-08 (Last-Factor Protection)

| Check | Status | Notes |
|-------|--------|-------|
| Removal blocked correctly | VERIFIED_SAFE | `canRemovePasskey` returns false when only one factor remains and it is the last passkey. |
| Server-side enforcement | VERIFIED_SAFE | Check runs in `/api/account/webauthn/remove` route handler; client cannot bypass. |
| Concurrent bypass | PARTIALLY_VERIFIED | No concurrency test; check-then-update not wrapped in transaction; race window theoretical. |
| Alternative factor usable | PARTIALLY_VERIFIED | `countFactors` checks presence (passwordHash, verified email/phone, mfaEnabledAt, FaceProfile, non-revoked passkey), not usability (e.g., not locked). |
| Recovery availability considered | PARTIALLY_VERIFIED | Password remains a factor; recovery via password recovery still possible. Not explicitly tested. |
| Unauthorized removal | VERIFIED_SAFE | Session required; credential ownership verified (`cred.userId !== session.id` → 404). |
| Revocation/audit | VERIFIED_SAFE | Sets `revokedAt`/`revokedReason='USER_REMOVED'`; records `WEBAUTHN_CREDENTIAL_REMOVED`. |

## D-09 (Password Recovery Passkey Invalidation)

| Check | Status | Notes |
|-------|--------|-------|
| All passkeys revoked | VERIFIED_SAFE | `updateMany` sets `revokedAt` + `revokedReason='PASSWORD_RECOVERY'` for all non-revoked credentials in transaction. |
| Atomic with password reset | VERIFIED_SAFE | Inside `db.$transaction`; if transaction throws, rollback. |
| Session revocation intact | VERIFIED_SAFE | `sessionVersion` incremented + mobile sessions revoked in same transaction. |
| Failed recovery no revoke | VERIFIED_SAFE | Revocation only after token consumption and user validation. |
| Concurrent recovery/auth | PARTIALLY_VERIFIED | Revoked credential rejected in `authenticate/finish` (`cred.revokedAt` → 401). Not load-tested. |
| Audit sensitive data | VERIFIED_SAFE | Audit records event type only; no credentials/secrets logged. |

## Tests run
- `tests/password-recovery-core.test.ts`: pass 4.
- `tests/password-recovery-wiring.test.mjs`: pass 5.
- `npx tsc --noEmit`: pass.

## Route-handler coverage
No dedicated D-08/D-09 route-handler tests exist; logic verified by code inspection only.

## Scope
- D-03 remains unimplemented (VERIFIED_SAFE).
- No Android, production, DNS or infrastructure changes (VERIFIED_SAFE).

No code or configuration was modified. Stop and wait for owner.
