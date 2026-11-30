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

## Stage 55 update — workflow / assignment follow-up
- Done (source + unit/static tests): block new workflow instances for archived/issued/ready-for-pickup/completed/rejected/unknown statuses; exclude these from start queue.
- Done (source + unit tests): assignment enforces the request service's department for both eligible listing and actual manual/automatic assignment; capacity override cannot bypass department/branch/role/skill checks. Capacity-zero sorting is guarded.
- Done (source + unit tests): after RETURN, the same reviewer may review the same step again; approvals from other steps still enforce distinct-approver rules.
- Done (source + integration-style unit test): document-review gate is also triggered by custom workflow steps that map to review/approval statuses or use review/document permissions; finance steps remain exempt.
- Done (source): active workflow dashboard scopes requests before fetching instances; queue fetches up to 1000 candidates and returns up to 200 without active instances.
- Still OPEN: PostgreSQL concurrency/capacity tests, HTTP authorization matrix, E2E and full Build/Prisma validation (npm registry DNS unavailable in this run; no lockfile or dependencies present).


## Stage 56 update — Rial invoice and payment
- Done (source + unit/static tests): new invoices store `convertedAmount` and all line items in Rial with `convertedCurrency=IRR`; invoice/payment UI and bank transfer amount display Rial.
- Done (source + unit tests): manual receipt OCR amount compares against Rial; new Payment rows use IRR; gateway adapter contract now accepts IRR; finance approval and reconciliation normalize legacy IRT/Toman invoices without mutating historical rows.
- Done (source): finance revenue summary, payment list labels, case sheet and printable service form render Rial for new payments/invoices.
- Still OPEN: implement and bank-test a real IRR gateway adapter; run real bank receipt OCR cases and PostgreSQL payment/reconciliation tests; run full npm test/build and Prisma validation after dependencies/network are available.


## Stage 57 update — receipt OCR validation
- Done (source + unit/static tests): OCR receipt values now normalize Persian/Arabic digits, amount separators, common Gregorian date formats, bank names and trace numbers. Explicit Toman OCR amounts convert to Rial before comparison.
- Done (source + unit tests): finance mismatch gate now includes the bank name; any confirmed mismatch requires a recorded manual override reason. OCR remains advisory and never auto-approves payment.
- Done (source): finance API returns only allowlisted bounded OCR fields; full raw OCR payload is not sent to the browser. Admin payment table displays extracted bank, amount, date and trace.
- Done (schema): added nullable `receiptBankMatch` to SQLite/PostgreSQL schemas and additive PostgreSQL constraint SQL `011_stage57_receipt_bank_match.sql`; SQLite development schema uses guarded `db:push`.
- Done: restored missing `.env.sqlite.example` template with explicitly DEV-ONLY fake banking details and placeholder secrets.
- Tests: 169 JS tests + 11 selected TS tests passed; strict TS for changed pure cores and syntax checks passed.
- Still OPEN: real OCR service contract/accuracy validation, real bank statement reconciliation, PostgreSQL migration execution and full npm test/build/Prisma validation.

## Stage 57 hardening update
- Done (source + unit tests): Jalali→Gregorian date conversion, Persian/Latin Iranian bank-name aliases, rejection of receipts paid before the request's first invoice (`RECEIPT_BEFORE_INVOICE`, 10-min tolerance), canonical bank-trace storage (unique-constraint bypass fix), OCR client hardening (no redirects, https-only in production, response size cap), strict single-number amount parsing.
- Product note: the before-invoice rule is a product decision applied against the earliest invoice of the request; revisit if payment-before-invoice is a legitimate flow.

## Stage 58
- Applied owner patches (online-form flow + department visibility after payment + finance sees all categories); fixed: free services (fee<=0) never become PAID, so department visibility now also allows fee<=0.
- Added: live-face still capture attached to citizen cases (FACE_CAPTURE, encrypted, consent text updated), finance full-case API+panel (`/api/admin/finance/case`, audited).
- Not verified here: Prisma client calls (no node_modules/DB in sandbox), browser camera capture, retention policy for attached face photos.
- Pre-existing failing tests (also fail on stage 57 original): special-identity-core 'required uploads are not appointment-ready until verified'; stage37 '.env.example'.
