# ACMS — PostgreSQL migration-history repair strategy (PROPOSAL — nothing here has been executed)

Status: **FAIL (verified defect), repair BLOCKED on your approval and on a disposable PostgreSQL instance.**
No migration was deleted, renamed, overwritten, regenerated or applied. No baseline was created.

## 1. Verified evidence

| Check | Result |
|---|---|
| `prisma/migrations/` contents | one folder, `20261128123000_passport_family_members/migration.sql` |
| `migration.sql` dialect | **SQLite DDL**: `DATETIME`, `TEXT NOT NULL PRIMARY KEY`, `REFERENCES "ConsularRequest" (...)` with no PostgreSQL types or constraint names |
| `prisma/migrations/migration_lock.toml` | **missing** |
| Project's own `assertPostgresMigrationHistory()` (lib/prisma-migration-guard.mjs) | **rejects**: `migration_lock.toml is missing or does not declare provider = "postgresql"` |
| Baseline for the other 66 tables | **none**. The single migration `ALTER`s nothing and `CREATE`s only one table that has an FK to `ConsularRequest`, which no migration creates. `prisma migrate deploy` on an empty PostgreSQL database cannot succeed. |
| `scripts/create-pg-baseline.mjs` / `pg-baseline-core.mjs` | refuses while `prisma/migrations` exists ("refusing to overwrite or append"). This is the safeguard your brief asks to respect. |
| `prisma/postgres-constraints/001…011*.sql` | 11 hand-written files (257 lines). None mentions `PassportFamilyMemberApplication`. Files mention these directories in `local-verify.ps1`, `compare-postgres-databases.mjs`, `restore-postgres-backup.ts` and `docs-production-postgresql.md`; **I did not trace when or how they are applied** — confirm before step 4. |

## 2. Decision needed from you (blocks everything below)

Has the SQLite-flavoured migration ever been applied to ANY PostgreSQL database (staging, a colleague's machine, production)?
Check with `npm run db:status:pg` against each such database and look for a row for `20261128123000_passport_family_members` in `_prisma_migrations`.

* **Never applied to PostgreSQL (expected; it cannot have succeeded)** → follow Path A.
* **Applied somewhere** → follow Path B. Do not use Path A on that database.

## 3. Path A — rebuild history on a disposable database (recommended)

Every step runs on a **disposable** PostgreSQL target only. Each step needs your explicit "go".

1. **Quarantine, don't delete.** Move `prisma/migrations/20261128123000_passport_family_members/` to `prisma/_quarantine/` (kept in the repo for review). *Approval required: migration-history replacement.*
2. **Generate the baseline** with the project's tool: `npm run db:baseline:pg`. It diffs `schema.postgres.prisma` (now 67 models, including `PassportFamilyMemberApplication`) from empty and writes `migration_lock.toml` with `provider = "postgresql"`. Review the SQL by eye.
3. **Integrate the 11 constraint files** as ordered follow-up migrations (`…_constraints_001_011`), made idempotent where possible (`IF NOT EXISTS`). First diff each file against the baseline output: some indexes/uniques may already be generated from the schema.
4. **Verify on a clean disposable database**, in this order, and record the real output:
   `npm run db:validate:pg` → `npm run db:migrate:pg` → `npm run db:status:pg` → `npm run db:check:structure:pg` → `npm run db:check:orphans:pg` → `npm run test:payment:pg` → `npm run test:engines:pg`.
5. **Data-migration rehearsal**: `npm run db:sync:sqlite-source && npm run db:generate:sqlite-source && npm run db:generate:pg`, then the dry-run (`npx tsx scripts/migrate-sqlite-to-postgres.ts`, writes nothing), then `--execute` on a disposable target with the three environment safeguards the script already demands. Compare with `npm run db:compare:pg`.
6. Only then consider staging. Production is out of scope for this phase.

## 4. Path B — a database already holds the old history

Never reset. Use a forward-only migration: write a new PostgreSQL migration that creates the table idempotently, mark the bad entry with `prisma migrate resolve` after review by the person who owns that database, and keep the quarantined SQL for audit. Needs a case-by-case plan once Step 2 identifies the database.

## 5. PostgreSQL DDL the baseline is expected to contain for the missing table

Illustrative, for review only. The generator's output is authoritative.

```sql
CREATE TABLE "PassportFamilyMemberApplication" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "relationship" TEXT NOT NULL,
  "fatherName" TEXT,
  "grandfatherName" TEXT,
  "dateOfBirth" TEXT,
  "residenceDocumentType" TEXT,
  "residenceDocumentNumber" TEXT,
  "residenceValidUntil" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "reviewNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PassportFamilyMemberApplication_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PassportFamilyMemberApplication_requestId_status_idx"
  ON "PassportFamilyMemberApplication"("requestId", "status");
ALTER TABLE "PassportFamilyMemberApplication"
  ADD CONSTRAINT "PassportFamilyMemberApplication_requestId_fkey"
  FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```

## 6. What is needed to run steps 4–5

Node dependencies installed (`npm ci`), the Prisma CLI, and a disposable PostgreSQL (e.g. `docker compose -f compose.dev.yaml up postgres`, or a throwaway local server). None of these existed in the environment where this analysis ran.
