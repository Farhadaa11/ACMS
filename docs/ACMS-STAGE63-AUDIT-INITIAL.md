# ACMS Stage 63 — Initial Audit (Evidence-based)

**Audit date:** 2026-11-30  
**Source archive:** `ACMS-UNIFIED-FINAL.zip`  
**Scope:** Initial structural inventory, package configuration, targeted static inspection, and executable test availability. This is not a production-readiness certification.

## Environment observed in this audit

- Node.js: `v22.16.0` (actual audit runtime; differs from the reported Node `22.23.5`)
- npm: `10.9.2` (actual audit runtime; differs from reported `10.9.9`)
- `tsx`: not available in the extracted audit runtime
- Dependencies were not installed; network access/package installation was unavailable.

## Repository inventory

The archive extracted successfully and contained 1,400 ZIP entries. Major project directories found include `app/`, `lib/`, `prisma/`, `android-app/`, `core-engines/`, `integration-staging/`, `scripts/`, `tests/`, `components/`, and `docs/`.


## Technology versions from package.json

- Next.js: `15.5.29`
- React: `^18.3.1`
- Prisma Client / Prisma CLI: `5.22.0`
- TypeScript: `^5.6.3`
- Node engine requirement: `>=20.9.0`
- `tsx`: `^4.19.2` (declared dependency, but not installed in audit runtime)

## Test execution evidence

### `npm test`

Attempted against the extracted archive. It did not start the test suite because the shell reported `tsx: not found` (exit 127). No conclusions about the tests in this command can be drawn.

### Direct Node test subset

Command: `node --test tests/payment-env-example.test.mjs tests/production-env.test.mjs tests/db-production-guard.test.mjs`

- 25 tests total
- 24 passed
- 1 failed
- Failure: `.env.sqlite.example: واریز بانکی و فیش فعال است و حساب نمونه معتبر است` — `PAYMENT_MODE` was undefined where the test expected `manual`.
- The compose payment example test passed.
- All included `production-env.test.mjs` and `db-production-guard.test.mjs` assertions passed in this run.

## Static findings requiring follow-up

1. `tests/production-db-config.test.ts` compares schemas after removing datasource blocks. A local reproduction of that comparison found only blank-line differences in the model text; this appears to be formatting-sensitive test logic rather than a demonstrated model mismatch. The TypeScript test itself could not be run because `tsx` is missing.
2. `.env.sqlite.example` does not currently define `PAYMENT_MODE`; this is independently corroborated by the direct test failure. Do not copy real banking details into examples. Any example account data must be explicitly fictional/demo-only and verified as such.
3. The previously supplied test report lists eight additional assertion failures, including MFA source-schema assertion, appointment calendar schema, legacy seed environment documentation, localization completeness, service-document workflow rules, and special-identity workflow. These were not re-executed in this runtime and remain **reported, not independently verified**.
4. The previously supplied report notes test wiring gaps for six test files and duplicate/root test variants. These wiring observations remain **reported, not independently verified** in this audit.

## Not executed / not certified

- Next.js production build
- Project TypeScript typecheck
- Prisma validate/generate
- SQLite migration/push against a fresh database and migration tests
- PostgreSQL connection, migrations, constraints, backup/restore
- ESLint
- Android typecheck/build/EAS
- Web ↔ Android API end-to-end integration
- OCR/face verification with actual model/runtime assets
- Real external government integrations (no credentials or official connection proof inspected)
- Load/performance tests and P95 measurement

## Recommended safe sequence

1. Install dependencies in a network-enabled, isolated workspace and record lockfile integrity.
2. Re-run the complete test suite and preserve raw output.
3. Resolve test-vs-implementation disagreements before changing business rules; do not make a test green by weakening security or workflow gates.
4. Address deterministic configuration/test failures first, including the SQLite example's missing payment mode.
5. Run Prisma validation and client generation for SQLite and PostgreSQL; then validate migration/constraint parity on disposable databases.
6. Run typecheck, lint, production build, Android checks, API contract tests, and controlled integration tests.
7. Complete security, performance, backup/restore, and deployment reports only with measured evidence.

## Status

**Stage 63 is in initial audit only. The project is not certified ready for production.** This report documents the observed archive, environment, commands, and blockers without claiming unexecuted validations.
