# Stage 23 — Database & Automated Testing Status

Date: 2026-11-16 (updated after Stage 23.1 hardening)

## Scope

Stage 23 begins verification of the Stage 22 security-hardened source. This report distinguishes checks actually executed from checks blocked by missing dependencies or infrastructure. No production database or citizen data was accessed or modified.

## Executed checks

| Check | Result | Evidence / notes |
|---|---|---|
| `npm run readiness` | PASS | 27 static checks, 0 errors, 3 warnings (latest run) |
| API route inventory | PASS (inventory only) | 82 route handlers detected; this is not a runtime API test |
| Cron route inventory | PASS (inventory only) | 4 cron handlers detected; not a runtime authorization test |
| Test-file inventory | PASS (inventory only) | All 32 files referenced by the `npm test` script exist |
| `node` syntax execution of readiness script | PASS | Script executed successfully through `npm run readiness` |
| SQLite/PostgreSQL Prisma schema comparison | PASS (structural observation) | `diff` shows provider/url differences plus the PostgreSQL explanatory comment; latest readiness also confirms 51 model names in both schemas |
| JavaScript syntax checks for all `scripts/*.mjs` and `scripts/*.js` | PASS | `node --check`; 0 syntax failures |
| PostgreSQL deploy/status migration guard | PASS (negative safety test) | Both commands stop before invoking Prisma when no reviewed migration SQL exists |

## Blocked / not executed

| Check | Status | Reason |
|---|---|---|
| Lockfile generation | BLOCKED | `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` timed out; offline retry failed because package metadata is not cached |
| `npm ci` | NOT RUN | No reviewed `package-lock.json` exists |
| `npm test` | BLOCKED | Attempted; exits 127 because `tsx` is not installed (`node_modules` is absent) |
| Next.js production build | NOT RUN | Dependencies, including Next.js and Prisma CLI, are not installed |
| Prisma PostgreSQL validation/generation | NOT RUN | Prisma CLI is unavailable in this workspace |
| PostgreSQL migration/deploy | BLOCKED | No `prisma/migrations/*/migration.sql` files exist and no disposable PostgreSQL endpoint was supplied |
| PostgreSQL booking concurrency test | NOT RUN | Requires a disposable PostgreSQL staging database |
| PostgreSQL `pg_dump` / `pg_restore` drill | NOT RUN | Requires PostgreSQL tooling, staging database, and controlled backup key |
| Full backup restore test | NOT RUN | No operational database/backup was provided for a safe restore drill |
| DAST, load, accessibility, independent security review | NOT RUN | Requires a separately authorized test environment and review process |

## Stage 23.1 safety improvements

- `scripts/db-production.mjs` now refuses `deploy` and `status` unless at least one `prisma/migrations/*/migration.sql` file exists. This prevents an empty migration history from being mistaken for a deployable database state.
- `scripts/final-readiness.mjs` now compares Prisma model names across SQLite and PostgreSQL schemas; the current repository has 51 models in each. This is model-name parity only, not proof that field types, indexes, relations, defaults, or provider-specific behavior are equivalent.
- All JavaScript/MJS files under `scripts/` passed `node --check`.
- The lockfile generation attempt was repeated with a bounded npm fetch timeout and timed out again; no lockfile was created.

## Readiness checker improvement

`scripts/final-readiness.mjs` now warns when:

1. `package-lock.json` is missing;
2. Prisma migration history is absent;
3. `node_modules` is absent, preventing local test/build/Prisma execution.

It also verifies that every test file referenced by `npm test` exists. These are static repository checks, not substitutes for running the test suite.

## Important database finding

`prisma/schema.prisma` remains SQLite and `prisma/schema.postgres.prisma` is the PostgreSQL variant. The repository contains no Prisma migration history. The existing migration plan explicitly states that the PostgreSQL baseline migration must be created and reviewed on a disposable staging database before `migrate deploy` can be used. Do not generate a guessed migration or run `db push` against production.

## Current result

- Static readiness checks: 27 PASS, 0 errors.
- Warnings: 3 (missing lockfile, missing migration history, dependencies absent).
- Automated unit/integration suite: not executed.
- PostgreSQL readiness: unverified.
- Production readiness: NOT APPROVED.

## Next required actions

1. In a controlled network-enabled build environment, generate and review `package-lock.json` using the project's exact `package.json`.
2. Run `npm ci`, then `npm test` and `npm run build`; record full logs and fix failures.
3. Provision disposable PostgreSQL staging, validate the schema, create/review the baseline migration, then test `migrate deploy` and `migrate status`.
4. Run the booking concurrency scenario on staging and verify the expected capacity invariant.
5. Perform encrypted backup verification and a full restore/consistency drill using non-production data.
6. Run authorized security, load, and accessibility tests; obtain independent security sign-off before real citizen data is processed.

## Safety

No production database changes, destructive migration, real citizen data access, or production deployment occurred during this stage.
