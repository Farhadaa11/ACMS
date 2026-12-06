# ACMS Phase 4G — D-08/D-09 Concurrency and Factor Verification

**Status:** Development-only remediation. No production, Android, or infrastructure changes.

## Backup
`C:\Users\PC\AppData\Local\Temp\kilo\acms-backup\project-phase4g` verified.

## Files changed
- `lib/webauthn/lifecycle.ts`: usable-factor counting (active, not locked, verified contacts, MFA, face, non-revoked passkeys); transactional `removePasskey`.
- `app/api/account/webauthn/remove/route.ts`: uses transactional `removePasskey`.
- `app/api/auth/webauthn/authenticate/finish/route.ts`: re-checks revocation before session issuance.

## Test results
- `npx tsc --noEmit`: pass.

## Remaining limitations
- No dedicated concurrency route tests executed (no harness).
- D-03 (Android) unimplemented.

## Rollback
Revert modified files from backup; no schema changes.
