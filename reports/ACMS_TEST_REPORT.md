# ACMS — Test Report (Stage 1 baseline)
**Environment:** Node v22.23.5, npm 10.9.9, global `tsx`. **No `node_modules`, no `package-lock.json`, no network (npm registry unreachable), no Docker, no PostgreSQL.**
Every file in `tests/` was run individually (`tsx --test` for `.ts`, `node --test` for `.mjs`). Results below are real exit codes/counts.
**Totals after fix:** 79 files, 566 pass, 0 fail, 6 skipped (SKIPPED ≠ PASS).
Before fix: 565 pass / 1 fail (`security.test.ts`, defect ACMS-D-001).
## Not executable here (BLOCKED)
| Step | Status | Reason |
|---|---|---|
| `npm ci` | BLOCKED | no lockfile; no registry access |
| `prisma validate` / `generate` | BLOCKED | prisma not installed |
| `tsc --noEmit` | BLOCKED | next/react/prisma/zod types not installed — result would be invalid |
| `npm run build` | BLOCKED | dependencies missing |
| `payment-postgres.integration.test.ts` | SKIPPED/BLOCKED | needs real PostgreSQL (opt-in env) |
| `upload-sanitize.test.ts` (5) | SKIPPED/BLOCKED | needs `sharp` |
| Docker health, migration, backup/restore on real PG | BLOCKED | no Docker/PostgreSQL |
| E2E citizen scenario | NOT RUN | no app runtime, no browser deps |
## Caveat
Most existing tests are unit tests of `*-core.ts` pure logic and source-text *guard* tests (regex over source). They do not prove DB atomicity, HTTP 401/403 behavior, or concurrency on a real PostgreSQL.
## Results per file
| Test ID | Module file | Pass | Fail | Skip | Exit | Duration ms | Status | Issue |
|---|---|---|---|---|---|---|---|---|
| T-001 | tests/appointment-calendar.test.ts | 11 | 0 | 0 | 0 | 317 | PASS |  |
| T-002 | tests/appointment-reschedule-rules.test.ts | 5 | 0 | 0 | 0 | 271 | PASS |  |
| T-003 | tests/appointment-smart.test.ts | 3 | 0 | 0 | 0 | 313 | PASS |  |
| T-004 | tests/audit-chain-concurrency.test.ts | 4 | 0 | 0 | 0 | 262 | PASS |  |
| T-005 | tests/backup-restore.test.ts | 3 | 0 | 0 | 0 | 515 | PASS |  |
| T-006 | tests/bank-info.test.ts | 6 | 0 | 0 | 0 | 233 | PASS |  |
| T-007 | tests/biometric.test.ts | 18 | 0 | 0 | 0 | 398 | PASS |  |
| T-008 | tests/calendar-ui-wiring.test.ts | 4 | 0 | 0 | 0 | 280 | PASS |  |
| T-009 | tests/camera-quality.test.ts | 10 | 0 | 0 | 0 | 314 | PASS |  |
| T-010 | tests/capped-create.test.ts | 6 | 0 | 0 | 0 | 359 | PASS |  |
| T-011 | tests/capture.test.ts | 9 | 0 | 0 | 0 | 293 | PASS |  |
| T-012 | tests/core.test.ts | 23 | 0 | 0 | 0 | 511 | PASS |  |
| T-013 | tests/csp-core.test.ts | 7 | 0 | 0 | 0 | 268 | PASS |  |
| T-014 | tests/doc-access.test.ts | 13 | 0 | 0 | 0 | 272 | PASS |  |
| T-015 | tests/document-review.test.ts | 3 | 0 | 0 | 0 | 217 | PASS |  |
| T-016 | tests/document-version.test.ts | 8 | 0 | 0 | 0 | 541 | PASS |  |
| T-017 | tests/face-review.test.ts | 4 | 0 | 0 | 0 | 226 | PASS |  |
| T-018 | tests/face-robustness.test.ts | 15 | 0 | 0 | 0 | 504 | PASS |  |
| T-019 | tests/face.test.ts | 6 | 0 | 0 | 0 | 301 | PASS |  |
| T-020 | tests/family-access.test.ts | 6 | 0 | 0 | 0 | 343 | PASS |  |
| T-021 | tests/finance.test.ts | 9 | 0 | 0 | 0 | 318 | PASS |  |
| T-022 | tests/forms.test.ts | 13 | 0 | 0 | 0 | 282 | PASS |  |
| T-023 | tests/gaps.test.ts | 17 | 0 | 0 | 0 | 382 | PASS |  |
| T-024 | tests/hardening.test.ts | 16 | 0 | 0 | 0 | 376 | PASS |  |
| T-025 | tests/health-core.test.ts | 2 | 0 | 0 | 0 | 273 | PASS |  |
| T-026 | tests/i18n.test.ts | 6 | 0 | 0 | 0 | 340 | PASS |  |
| T-027 | tests/identity-flow.test.ts | 10 | 0 | 0 | 0 | 314 | PASS |  |
| T-028 | tests/login-failure.test.ts | 5 | 0 | 0 | 0 | 242 | PASS |  |
| T-029 | tests/manual-payment.test.ts | 2 | 0 | 0 | 0 | 256 | PASS |  |
| T-030 | tests/media-image-core.test.ts | 3 | 0 | 0 | 0 | 275 | PASS |  |
| T-031 | tests/messenger.test.ts | 16 | 0 | 0 | 0 | 379 | PASS |  |
| T-032 | tests/mfa-wiring.test.ts | 6 | 0 | 0 | 0 | 271 | PASS |  |
| T-033 | tests/migrate-order.test.ts | 3 | 0 | 0 | 0 | 277 | PASS |  |
| T-034 | tests/payment-postgres.integration.test.ts | 0 | 0 | 1 | 0 | 322 | SKIPPED (BLOCKED) |  |
| T-035 | tests/payment.test.ts | 12 | 0 | 0 | 0 | 320 | PASS |  |
| T-036 | tests/pgdump.test.ts | 2 | 0 | 0 | 0 | 270 | PASS |  |
| T-037 | tests/portal.test.ts | 10 | 0 | 0 | 0 | 342 | PASS |  |
| T-038 | tests/pricing.test.ts | 7 | 0 | 0 | 0 | 296 | PASS |  |
| T-039 | tests/production-db-config.test.ts | 3 | 0 | 0 | 0 | 259 | PASS |  |
| T-040 | tests/pwa.test.ts | 9 | 0 | 0 | 0 | 355 | PASS |  |
| T-041 | tests/rbac.test.ts | 13 | 0 | 0 | 0 | 265 | PASS |  |
| T-042 | tests/routing.test.ts | 18 | 0 | 0 | 0 | 287 | PASS |  |
| T-043 | tests/schema-duplicate-fields.test.ts | 4 | 0 | 0 | 0 | 214 | PASS |  |
| T-044 | tests/security-headers.test.ts | 3 | 0 | 0 | 0 | 219 | PASS |  |
| T-045 | tests/security.test.ts | 9 | 0 | 0 | 0 | 307 | PASS | ACMS-D-001 (fixed) |
| T-046 | tests/signup-track.test.ts | 21 | 0 | 0 | 0 | 372 | PASS |  |
| T-047 | tests/ssrf-core.test.ts | 4 | 0 | 0 | 0 | 230 | PASS |  |
| T-048 | tests/tailwind-pipeline.test.ts | 4 | 0 | 0 | 0 | 224 | PASS |  |
| T-049 | tests/totp.test.ts | 10 | 0 | 0 | 0 | 284 | PASS |  |
| T-050 | tests/transfer.test.ts | 5 | 0 | 0 | 0 | 255 | PASS |  |
| T-051 | tests/tx-retry.test.ts | 4 | 0 | 0 | 0 | 230 | PASS |  |
| T-052 | tests/tz-core.test.ts | 7 | 0 | 0 | 0 | 302 | PASS |  |
| T-053 | tests/upload-ratelimit-wiring.test.ts | 6 | 0 | 0 | 0 | 277 | PASS |  |
| T-054 | tests/upload-sanitize.test.ts | 0 | 0 | 5 | 0 | 353 | SKIPPED (BLOCKED) |  |
| T-055 | tests/upload-security-core.test.ts | 1 | 0 | 0 | 0 | 226 | PASS |  |
| T-056 | tests/workflow-guards.test.ts | 10 | 0 | 0 | 0 | 310 | PASS |  |
| T-057 | tests/workflow.test.ts | 9 | 0 | 0 | 0 | 354 | PASS |  |
| T-058 | tests/audit-lock-sql.test.mjs | 1 | 0 | 0 | 0 | 105 | PASS |  |
| T-059 | tests/audit-rechain-guard.test.mjs | 2 | 0 | 0 | 0 | 106 | PASS |  |
| T-060 | tests/backup-stream.test.mjs | 3 | 0 | 0 | 0 | 320 | PASS |  |
| T-061 | tests/calendar-integrity-sql.test.mjs | 5 | 0 | 0 | 0 | 108 | PASS |  |
| T-062 | tests/clamd-health.test.mjs | 2 | 0 | 0 | 0 | 147 | PASS |  |
| T-063 | tests/db-production-guard.test.mjs | 4 | 0 | 0 | 0 | 129 | PASS |  |
| T-064 | tests/db-schema-core.test.mjs | 9 | 0 | 0 | 0 | 174 | PASS |  |
| T-065 | tests/family-upload-review-race.test.mjs | 3 | 0 | 0 | 0 | 148 | PASS |  |
| T-066 | tests/lint-config.test.mjs | 2 | 0 | 0 | 0 | 126 | PASS |  |
| T-067 | tests/lockfile-bootstrap.test.mjs | 19 | 0 | 0 | 0 | 129 | PASS |  |
| T-068 | tests/migration-safety.test.mjs | 11 | 0 | 0 | 0 | 118 | PASS |  |
| T-069 | tests/next15-security-upgrade.test.mjs | 4 | 0 | 0 | 0 | 104 | PASS |  |
| T-070 | tests/payment-failure-race-guard.test.mjs | 2 | 0 | 0 | 0 | 100 | PASS |  |
| T-071 | tests/payment-gateway-txid-conflict.test.mjs | 2 | 0 | 0 | 0 | 116 | PASS |  |
| T-072 | tests/payment-invoice-claim-guard.test.mjs | 2 | 0 | 0 | 0 | 99 | PASS |  |
| T-073 | tests/payment-postgres-harness-guard.test.mjs | 2 | 0 | 0 | 0 | 101 | PASS |  |
| T-074 | tests/pg-infra.test.mjs | 7 | 0 | 0 | 0 | 136 | PASS |  |
| T-075 | tests/portable-postgres.test.mjs | 17 | 0 | 0 | 0 | 139 | PASS |  |
| T-076 | tests/production-env.test.mjs | 19 | 0 | 0 | 0 | 834 | PASS |  |
| T-077 | tests/run-bin.test.mjs | 3 | 0 | 0 | 0 | 171 | PASS |  |
| T-078 | tests/tariff-read-scope-guard.test.mjs | 2 | 0 | 0 | 0 | 101 | PASS |  |
| T-079 | tests/ticket-concurrency-guard.test.mjs | 2 | 0 | 0 | 0 | 115 | PASS |  |

## Stage 2 additions
| Test ID | Module | Test case | Expected | Actual | Status | Evidence |
|---|---|---|---|---|---|---|
| T-080 | Security/AuthZ (static) | All 95 API routes have guard or allowlist entry | none unguarded | none unguarded | PASS | `tsx --test tests/api-route-guards.test.ts` |
| T-081 | Security/AuthZ (static) | Allowlist has no stale entries | none stale | none | PASS | same |
| T-082 | Security/RateLimit (static) | Public mutating routes call rateLimit | all do | all do | PASS | same |
| T-083 | Mutation check | Probe route without guard | test fails | failed as expected; passes after removal | PASS | manual run |

Limitation: these prove a guard *call exists in the file*, not that its permission/scope is correct. HTTP-level 401/403/IDOR tests remain NOT RUN (no app runtime).
Totals now: 80 files, 569 pass, 0 fail, 6 skipped.

## Stage 3 additions
| Test ID | Module | Test case | Status | Evidence |
|---|---|---|---|---|
| T-084 | Audit atomicity (source guard) | role change + audit in one $transaction | PASS (fails on old code) | `tests/user-access-audit-atomic.test.ts` |
| T-085 | Audit atomicity (source guard) | no standalone audit() after mutation | PASS | same |
| T-086 | RBAC (source guard) | SUPER_ADMIN-only; protected targets rejected | PASS | same |

Totals now: 81 files, 572 pass, 0 fail, 6 skipped. `tsc --noEmit` still BLOCKED; the edited route was only syntax-checked with `--noResolve`, so type correctness of the edit is **unverified**.

## Stage 4 additions
| Test ID | Module | Test case | Status | Evidence |
|---|---|---|---|---|
| T-087..T-100 | Audit atomicity (source guard) | 7 mutation/audit pairs + 5 no-standalone-audit checks + mfa client + pay/manual ordering | PASS (13 fail on original code) | `tests/audit-atomicity-routes.test.ts` |

Totals now: 82 files, 586 pass, 0 fail, 6 skipped. Still NOT RUN: rollback-on-audit-failure on PostgreSQL, `tsc --noEmit`, build.

## Stage 5 additions
| Test ID | Module | Test case | Status | Evidence |
|---|---|---|---|---|
| T-101..T-105 | Payment audit atomicity (source guard) | verified+audit one tx; no swallowed audit; P2002 handling kept; start audited in tx; releaseFailed hook ordering | PASS (4 of 5 fail on original code) | `tests/payment-audit-atomicity.test.ts` |
| T-106 | Payment race guards (updated) | failure-race + txId-conflict guards adapted to new call shape | PASS | updated `.mjs` guards |

Totals now: 83 files; see run below. Still NOT RUN: forced audit failure => rollback on PostgreSQL; callback retry idempotency on PostgreSQL; `test:payment:pg`.
