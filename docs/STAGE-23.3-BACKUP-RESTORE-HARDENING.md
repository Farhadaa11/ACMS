# ACMS Stage 23.3 — Backup Restore Hardening

Date: 2026-11-16

## Scope

Harden the local restore utility so an operator cannot accidentally overwrite an existing destination while restoring an encrypted backup.

## Finding

The previous `scripts/restore-backup.ts` used `writeFileSync(output, ...)` with the default write mode. That could replace an existing file at the requested destination. A mistaken output path could therefore destroy unrelated data.

## Changes

- Added `lib/backup-restore.ts` with `restoreBackupToNewFile`.
- The helper decrypts and authenticates the backup before creating the destination.
- The destination is created with exclusive `wx` semantics and mode `0600` (where supported), preventing replacement and closing the check/write race.
- Empty decrypted payloads are rejected.
- If writing fails after destination creation, the partial destination is removed on a best-effort basis.
- Updated `scripts/restore-backup.ts` to use the helper, report errors, and state that existing destinations are never overwritten.
- Added `tests/backup-restore.test.ts` to `npm test`.

## Verification performed

- Transpiled the exact TypeScript implementation and focused test with the installed global TypeScript compiler API into a temporary directory.
- Ran `node --test` against the transpiled focused test: **3 passed, 0 failed**.
  - Creates a new destination and preserves decrypted bytes.
  - Confirms destination file mode is `0600` on this Linux environment.
  - Refuses to overwrite an existing file and preserves its original contents.
  - Rejects a wrong key and leaves no destination behind.
- `node --check scripts/final-readiness.mjs`: passed.
- `node --check scripts/db-production.mjs`: passed.
- `npm run readiness`: **27 PASS, 0 errors, 3 warnings**.
- Readiness inventory now sees **34 test files** referenced by `npm test`.

## Not verified / release blockers

- Full `npm test` was not run: `node_modules` is absent and `tsx` is unavailable.
- Next.js build, Prisma CLI validation/generation, PostgreSQL migration, and PostgreSQL runtime behavior were not run.
- No real `pg_dump` / `pg_restore` round-trip was performed.
- No complete backup/restore drill against a disposable database was performed.
- No production data, production database, or live deployment was touched.

## Status

The local restore utility's overwrite protection is **confirmed by focused tests**. End-to-end backup recoverability and production readiness remain **unverified**. ACMS remains **not approved for production**.
