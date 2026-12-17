# ACMS — Remaining Work (prioritized)

| Pri | Item | Status | Blocker | Needed test | Effort |
|---|---|---|---|---|---|
| CRITICAL | Generate & commit `package-lock.json`, pin deps (D-002) | OPEN | needs network | `npm ci` in CI | S |
| CRITICAL | Run `prisma validate/generate` on all 3 schemas; check parity | OPEN | needs deps | schema parity script | S |
| CRITICAL | Backup → verify → restore on real PostgreSQL; persistent volume | OPEN | needs Docker/PG | restore test w/ row counts | M |
| CRITICAL | Per-route authn/authz audit of 95 API routes + server actions; IDOR/mass-assignment tests at HTTP level | OPEN | needs running app | tests/security (401/403 matrix) | L |
| CRITICAL | Payment: callback signature, replay, idempotency, over-payment, refund on real PG | OPEN | needs PG | run `test:payment:pg` + new tests | M |
| CRITICAL | Audit chain concurrency on real PG | OPEN | needs PG | concurrent append test | S |
| HIGH | Configurable/versioned Workflow models (D-004) — needs design approval before schema change | OPEN | design decision | workflow suite (12 mandatory cases) | XL |
| HIGH | Migration history (D-003) | OPEN | needs PG | migrate deploy on scratch DB | M |
| HIGH | Assignment: capacity, cross-branch denial, concurrency | OPEN | needs PG | 9 mandatory cases | M |
| HIGH | SLA extension/history, Appointment concurrency | OPEN | needs PG | mandatory cases | M |
| MEDIUM | Dashboards scope/pagination/empty-state; Notifications dedup | OPEN | needs app+DB | dashboard tests | M |
| MEDIUM | E2E citizen scenario (Playwright is installed globally; app deps are not) | OPEN | deps | e2e | L |
| LOW | Pashto translations need native review (existing note in dict) | OPEN | — | — | S |

Done in Stage 1: D-001 (i18n regression), baseline, reports.

## Added in Stage 3
| Pri | Item | Status |
|---|---|---|
| HIGH | Move remaining sensitive mutations to `$transaction` + `writeAuditTx` (D-007): mfa-reset, tariffs, pay/manual, approvals, branches, backup | OPEN — change per route, each needs PG-backed test |
| HIGH | Run `tsc --noEmit` to confirm the Stage 3 edit type-checks | OPEN — needs deps |

## Stage 4 update
- D-007: 6 routes done (source level). Still needed: PG test that forces the audit insert to fail and asserts the mutation rolled back; enumerate any other `audit()`-after-mutation routes (grep `await audit(` across `app/api`).
- D-008 (approval vs applyStatus): needs product decision.

- Measured: 52 route files under `app/api` still contain `await audit(`. Many are legitimately audit-only (login, view/download), but each must be classified; mutation+audit pairs among them remain D-007 candidates (OPEN).

## Stage 5 update
- D-009 fixed (source level). Needs PG tests: (1) audit insert forced to fail ⇒ payment stays PENDING; (2) callback replay after failure ⇒ single VERIFIED + single audit row; (3) concurrent duplicate txId ⇒ one winner.
- D-007 remainder: see Initial Audit “Stage 5” list, ordered by sensitivity (identity data, request status change, exchange rate first).
