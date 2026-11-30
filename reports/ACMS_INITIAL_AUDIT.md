# ACMS — Initial Audit (Stage 1: static review + baseline)

**Scope of evidence:** static reading of the source plus the test baseline in `ACMS_TEST_REPORT.md`. Nothing here was verified against a running app or PostgreSQL (none available). Hence **no feature is marked IMPLEMENTED_AND_TESTED** for runtime behavior; unit-level tests are noted separately.

Project facts: Next.js 15.5.29, React 18, Prisma 5.22.0, Zod 4, 280 files in app/lib/components, 95 API routes, 3 Prisma schemas (`schema.prisma`, `schema.postgres.prisma`, `schema.sqlite-source.prisma`), 60 models, `Role` stored as `String` (not an enum), 79 test files. Archive folder is named `ACMS-stage33` although the zip is named stage34.

## Defects
| ID | Module | Path | Problem | Severity | Status |
|---|---|---|---|---|---|
| ACMS-D-001 | i18n/Payment | `app/api/pay/route.ts:58`, `lib/i18n/dict-messages.ts` | Message "فاکتور دیگر معتبر…" had no en/ps translation; `security.test.ts` failed (regression from Stage 32 invoice-claim work) | LOW | FIXED, test re-run green |
| ACMS-D-002 | Build/Deps | repo root | No `package-lock.json`; CI runs `npm ci` and would fail; deps not pinned (`^` ranges) | HIGH | OPEN |
| ACMS-D-003 | Migrations | `prisma/` | No `prisma/migrations` dir; schema changes rely on baseline script + hand-written SQL in `prisma/postgres-constraints/` (partial indexes Prisma cannot express) — drift risk | HIGH | OPEN, needs real PG |
| ACMS-D-004 | Workflow | `prisma/schema.postgres.prisma`, `lib/request-workflow*.ts` | No Workflow definition/version/step/transition models. Only `ConsularRequest.status` + `RequestEvent` + `RequestApproval`; requirement “per-service configurable workflow with versioning” is NOT_IMPLEMENTED | HIGH | OPEN |
| ACMS-D-005 | Docker | `compose.stage34-payment-test.yaml` | Uses `tmpfs` for PG data by design (disposable test DB). This matches the “tmpfs, no mount” observation in your earlier report: the observed container is likely this test compose, not `compose.yaml` (which uses named volume `acms_pgdata`). I cannot inspect your live Docker. | MEDIUM | NEEDS_MANUAL_REVIEW |
| ACMS-D-006 | Test quality | `tests/*` | Many "guard" tests are regex checks on source text; no HTTP-level authz/IDOR tests, no real-PG concurrency tests except the skipped payment one | HIGH | OPEN |

## Feature status (evidence level: static + unit baseline)
| Area | Status | Notes |
|---|---|---|
| Audit chain advisory lock | PARTIALLY_IMPLEMENTED (code correct, untested on real PG) | `lib/audit-chain.ts:47` uses `pg_advisory_xact_lock(...)::text AS locked` — the void-deserialization fix is present. Unit/guard tests pass; not run on PostgreSQL. |
| RBAC core | IMPLEMENTED_BUT_UNTESTED (unit) | 10 roles in `lib/rbac-core.ts`; permission-matrix unit tests pass. Backend 401/403 on all 95 routes not verified. |
| Middleware | IMPLEMENTED_BUT_UNTESTED | Origin/CSRF check (403) for mutating requests; matcher covers all routes. No auth in middleware itself (auth presumably in routes — NEEDS_MANUAL_REVIEW per route). |
| Payment (invoice claim, gateway txId unique, failure race) | IMPLEMENTED_BUT_UNTESTED on PG | `gatewayTxId`, `gatewayRef`, `bankTraceNumber` unique in schema; guard + core tests pass; PG integration test SKIPPED. Callback signature, idempotency key, refund, over-payment guard: NEEDS_MANUAL_REVIEW. |
| Tariff/Finance | IMPLEMENTED_BUT_UNTESTED | tariff versioning present (`version` field, line 110/551 area) — to confirm. Reports/reconciliation: NEEDS_MANUAL_REVIEW. |
| Workflow | PARTIALLY_IMPLEMENTED | status transitions + guards + approvals exist; no configurable/versioned workflow (D-004). |
| Assignment | PARTIALLY_IMPLEMENTED | `AssignmentHistory`, `lib/routing*.ts` exist; capacity/specialty/absence delegation: NEEDS_MANUAL_REVIEW. |
| Appointments | IMPLEMENTED_BUT_UNTESTED on PG | slot/holiday/no-show logic + partial unique indexes in SQL files; concurrency on PG not run. |
| Uploads/documents | IMPLEMENTED_BUT_UNTESTED | upload policy, sanitize, SSRF, doc-access tests pass; `sharp`-dependent tests skipped. |
| Face/liveness | IMPLEMENTED_BUT_UNTESTED | simulated tests only (`tests/helpers/face-sim.ts`) — not evidence of real verification. |
| SLA | PARTIALLY_IMPLEMENTED | `lib/sla.ts` exists; extension-with-approval history and delay reasons: NEEDS_MANUAL_REVIEW. |
| Notifications | PARTIALLY_IMPLEMENTED | `Notification`, `lib/notifications`; dedup + SMS-failure isolation: NEEDS_MANUAL_REVIEW. |
| Dashboards | NEEDS_MANUAL_REVIEW | real-DB usage, scope filters, empty-DB handling not checked. |
| Docker/Backup/Restore | BLOCKED_BY_ENVIRONMENT | scripts exist (`backup-postgres.ts`, `restore-postgres-backup.ts`, `verify-postgres-backup.ts`); never executed here. |
| Build, tsc, prisma validate | BLOCKED_BY_ENVIRONMENT | no deps/network. |

Not changed: IT_ADMIN case-scope NONE, role set, stack.

## Stage 2 findings (static review of 95 API routes)
- 77 routes contain a recognizable guard (`requirePerm`, `actor()`, `getSession`, `requireAfghanCitizen`, …); 18 did not match my first pattern. Manual reading: 1 uses `requireAfghanCitizen` (family biometric DELETE — ownership checked via `guardianId`, audited); 17 are pre-auth/public by design (login, register, OTP/MFA/face steps using step tokens/challenge sessions; public GETs; complaints; track; media; gateway callback).
- `pay/callback`: authenticity check, amount match, server-side inquiry, txId-uniqueness check, conditional `status=PENDING` update, forged/unknown callbacks recorded as security events. Design looks sound; **real-PG behavior not run**.
- `seo/redirect` + middleware: redirect targets are validated at admin write (`validateRedirect`: internal normalized path or `https://` with host, no credentials) and audited. Not user-controlled → no open redirect from untrusted input. Residual: an admin can create external redirects (LOW, by design).
- `track`: public by tracking code, rate-limited (30/min/IP), name masked, but returns event messages — INFO_DISCLOSURE risk is LOW; depends on unpredictability of tracking codes (NEEDS_MANUAL_REVIEW of code generator entropy).
- `complaints`: body parsed through zod object before `create` → no mass assignment.
- Not verified: whether each guard enforces the *right* permission and branch/department scope per route (needs HTTP tests with seeded users).

## Stage 3 findings (sensitive-route review)
| ID | Module | Path | Problem | Severity | Status |
|---|---|---|---|---|---|
| ACMS-D-007 | Audit atomicity | `lib/auth.ts` `audit()` runs its own transaction; callers mutate first, audit after | If the audit write fails after the mutation committed, the change persists with no audit row and the client gets an error. Sensitive routes with this pattern: `admin/user-access` (role/permission change), `admin/user-access/mfa-reset`, `admin/tariffs`, `pay/manual`, `admin/requests/approvals`, `admin/branches`, `admin/backup`. `admin/transfers` already mixes `writeAuditTx`. | MEDIUM | `user-access` PATCH FIXED; the other 6 OPEN |
- Reviewed OK (static): `documents/[id]` GET (session → `accessibleRequest` scope → 404 on no access, `no-store`, audited view/download) and PATCH (case.review permission, AV-CLEAN requirement for approval, optimistic `updateMany` + `writeAuditTx` in one transaction, 409 on concurrent change). `admin/user-access` PATCH: SUPER_ADMIN only, cannot target SUPER_ADMIN/CITIZEN/self, role/branch/department combination validated server-side, effective permissions read fresh from DB on each request (`lib/guard.ts`), so role changes apply immediately.

## Stage 4 update — D-007 status
D-007 (audit not atomic with mutation): FIXED at source level for `user-access` PATCH, `user-access/mfa-reset`, `tariffs` (POST+PATCH), `branches` (POST+PATCH), `pay/manual`, `requests/approvals` (decision claim). `admin/backup` is **not applicable** (file-system side effect cannot join a DB transaction; audit already awaited before returning the download, i.e. fail-closed).
New observation ACMS-D-008 (MEDIUM, OPEN): `requests/approvals` — the approval decision is committed (and audited) in one transaction, but `applyStatus` runs afterwards; if the case changed concurrently the approval stays APPROVED while the status change returns 409 (“دوباره درخواست ثبت کنید”). Pre-existing design; needs a product decision (apply status in the same transaction, or reopen the approval).
Not changed: other routes that call `audit()` outside the six above were not enumerated for mutations (see Remaining Work).

## Stage 5 — financial audit atomicity (D-007 continued)
Classification of the 52 route files that call `await audit(`: 21 are audit-only (no DB mutation precedes the audit: login, view/download, reports, …) → no action. 31 have a mutation before an audit (coarse heuristic); they are triaged by sensitivity.
- **ACMS-D-009 (HIGH → FIXED at source level):** `pay/callback` wrote `PAYMENT_VERIFIED` / `PAYMENT_FAILED` *after* the state change with `.catch(()=>{})`, so a VERIFIED payment (money) could exist with no audit row and the failure was silent. `pay` (start) did the same for `PAYMENT_STARTED`.
- Fix: verification + `PAYMENT_VERIFIED` in one `$transaction`; `releaseFailed(..., onTransitioned)` runs the audit hook inside its transaction, only after the conditional PENDING→FAILED transition; `PAYMENT_STARTED` audited inside the reservation transaction.
- **Behavior change (deliberate, fail-closed):** if the audit insert fails, the financial transition rolls back and the callback returns an error → the gateway retries; the callback path is idempotent (conditional `status=PENDING`, unique `gatewayTxId`). Previously the payment proceeded unaudited. **Not verified on PostgreSQL.**
- Still OPEN (D-007 remainder, by sensitivity): `account/password`, `account/identity-docs*`, `account/route` (identity data), `admin/requests` (status change), `admin/exchange-rate`, `admin/[res]` (13 audit calls), `admin/appointment-slots`, `appointments/[id]`, `admin/history`, `admin/seo`, `admin/theme`, `admin/rubika`, `admin/message`, `services`, family routes, `attendance`.
