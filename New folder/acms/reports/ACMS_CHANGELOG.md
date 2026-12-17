# ACMS — Changelog
## Stage 1
- `lib/i18n/dict-messages.ts`: added en/ps entries for two invoice-no-longer-payable messages (fixes `tests/security.test.ts`). Pashto text is a draft pending native review.
- Added `reports/*`.
No schema, DB, Docker or dependency changes. Rollback: revert that single file.

## Stage 2 (static authz review)
- Added `tests/api-route-guards.test.ts` (3 tests) and registered it in `npm test`. It is a static inventory guard: every `app/api/**/route.ts` must contain a recognizable guard or be in a documented public allowlist; public mutating routes must call `rateLimit*`. Mutation-checked (a probe route without guard makes it fail).
- No production code changed in this stage.

## Stage 3
- `app/api/admin/user-access/route.ts` PATCH: user update + `USER_ACCESS_CHANGED` audit now in one `db.$transaction` using `writeAuditTx` (import changed from `audit` to `writeAuditTx`). Rollback: revert this file. Not run against PostgreSQL; syntax-checked only (no type check possible without deps).
- Added `tests/user-access-audit-atomic.test.ts` (3 source-level guard tests, registered in `npm test`); mutation-checked (fails on the old code: 2 failures).

## Stage 4
- `lib/mfa.ts`: `resetMfa(userId, client = db)` — optional transaction client, backward compatible.
- `admin/user-access/mfa-reset`, `admin/tariffs` (POST, PATCH), `admin/branches` (POST, PATCH), `pay/manual`, `admin/requests/approvals`: mutation + `writeAuditTx` in one `$transaction`; `audit` import replaced by `writeAuditTx`. Branch P2002 handling unchanged (error propagates from the transaction). Rollback: revert these 6 files.
- Added `tests/audit-atomicity-routes.test.ts` (14 tests, registered in `npm test`); mutation-checked against the original zip (13 of 14 fail on old code).
- Verified: syntax check only (`tsc --noResolve`) + full suite 82 files / 586 pass / 0 fail / 6 skipped. Type-check and PostgreSQL behavior NOT verified.

## Stage 5
- `lib/payment.ts`: `releaseFailed(paymentId, requestId, invoiceId, code, onTransitioned?)` — optional in-transaction hook (no new imports; PG harness stays free of Next-only modules).
- `app/api/pay/callback/route.ts`: verification and audit in one `$transaction`; failure audits via the `releaseFailed` hook; removed swallowed `.catch(()=>{})` audits; `audit` import → `writeAuditTx`.
- `app/api/pay/route.ts`: `PAYMENT_STARTED` audited inside the reservation transaction.
- Existing guard tests **intentionally updated** because they had locked in the old non-transactional call form: `tests/payment-failure-race-guard.test.mjs`, `tests/payment-gateway-txid-conflict.test.mjs` (their race-protection assertions are kept; only the call/audit shape changed).
- Added `tests/payment-audit-atomicity.test.ts` (5 tests; 4 fail on the original code). Registered in `npm test`.
- Rollback: revert the 3 source files + 2 updated tests. `tsc` type-check and PostgreSQL behavior NOT verified.
