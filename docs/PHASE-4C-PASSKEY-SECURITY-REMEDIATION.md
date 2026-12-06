# ACMS Phase 4C — Passkey Security Remediation

**Status:** Development-only remediation complete within approved Web scope. No production, Android, or infrastructure changes.  
**Backups:** `C:\Users\PC\AppData\Local\Temp\kilo\acms-backup\project-phase4c` + `dev.db.pre-phase4b`.

---

## Backup verification
Backup created via robocopy excluding node_modules/.next/*.zip; verified `package.json` present.

## Exact files changed
- `lib/security-core.ts`: added `WEBAUTHN_*` security types + severities.
- `app/api/auth/webauthn/register/start/route.ts`: rate limiting (IP + user) + audit event.
- `app/api/auth/webauthn/register/finish/route.ts`: rate limiting + audit events (success/failure/duplicate/invalid challenge).
- `app/api/auth/webauthn/authenticate/start/route.ts`: rate limiting (IP + IP:account).
- `app/api/auth/webauthn/authenticate/finish/route.ts`: rate limiting + audit events + session issuance via `afterFactors` (MFA/face preserved).

## Security fixes
- Server-side rate limiting on all passkey endpoints (no client trust).
- Audit events for registration start/success/failure and authentication success/failure with actor, path, detail; no private keys/challenges/tokens logged.
- Successful passkey authentication flows through existing `afterFactors` → `finishLogin`/`createSession`; MFA and face still enforced; no parallel session mechanism.
- Failed verification never issues session (returns 401 before afterFactors).

## Tests actually executed
- `npx tsc --noEmit`: pass.
- `npx tsx --test tests/webauthn-core.test.ts`: 1 pass.

## Unresolved risks
- No real browser/authenticator integration tests (no framework installed; not approved to install).
- Concurrency tests not run; atomic guards present but unverified under load.
- D-08 (last-factor protection) and D-09 (recovery) unimplemented.
- D-03 (Android) deferred.

## Rollback
Revert modified route/lib files from backup; security-core changes reversible; no schema changes in this phase.
