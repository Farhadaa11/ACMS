# Stage 23.1 — Database Deployment Guard & Schema Parity

Date: 2026-11-16

## Changes

1. `scripts/db-production.mjs` checks for a non-empty Prisma migration history before `deploy` or `status`. If `prisma/migrations` or any `migration.sql` is absent, it exits with a clear error before invoking `npx prisma`.
2. `scripts/final-readiness.mjs` compares model names between `prisma/schema.prisma` and `prisma/schema.postgres.prisma`. Current result: 51 model names on each side, with no name mismatch.

## Verification evidence

- `node --check scripts/db-production.mjs`: PASS.
- `node --check scripts/final-readiness.mjs`: PASS.
- `node --check` for every `.mjs` and `.js` file under `scripts/`: PASS, zero syntax failures.
- `npm run readiness`: PASS, 27 static checks, 0 errors, 3 warnings.
- `node scripts/db-production.mjs deploy`: expected refusal because no migration history exists; Prisma was not invoked.
- `node scripts/db-production.mjs status`: expected refusal for the same reason; Prisma was not invoked.

## Limits

Model-name parity does not establish field-level parity or PostgreSQL compatibility. The deployment guard does not create migrations. A reviewed baseline migration must be generated on disposable PostgreSQL staging and checked into source control before deploy/status can proceed.

`npm install --package-lock-only` timed out in this environment. No `package-lock.json` was generated. `node_modules` is absent, so `npm ci`, `npm test`, Prisma validation/generation, Next.js build, PostgreSQL migration, booking concurrency, and backup/restore remain unverified.

No production database was contacted or changed. No production readiness claim is made.

## Stage 23.2 — Migration guard regression coverage

- Extracted PostgreSQL migration-history validation into `lib/prisma-migration-guard.mjs` so it can be tested without invoking Prisma or connecting to a database.
- `deploy` and `status` now require all of: a migrations directory, `migration_lock.toml` declaring `provider = "postgresql"`, and at least one non-empty `migration.sql` under a migration directory.
- Added four Node built-in regression tests covering absent history, missing/wrong provider lock, empty SQL, and a valid minimal migration history. Added the test file to the `npm test` command.
- Verification: `node --check` for the modified MJS files passed; `node --test tests/db-production-guard.test.mjs` passed 4/4; `node scripts/db-production.mjs deploy` exited 1 with the expected refusal before Prisma could be invoked because this repository still has no migration history.
- This guard checks the minimum structural prerequisites only. It cannot establish that a migration is complete, reviewed, safe, or compatible with the live schema; that requires Prisma and disposable PostgreSQL staging.
