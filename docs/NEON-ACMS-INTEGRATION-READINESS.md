# ACMS — Neon PostgreSQL Integration Readiness

**Status:** READ-ONLY. No database connection, migration, push, seed or build performed.

---

## Schema and Prisma
- Prisma 5.22.0 with separate SQLite (`schema.prisma`) and PostgreSQL (`schema.postgres.prisma`) schemas.
- Provider selection via `ACMS_DB_PROVIDER` / `--provider`.
- Migrations exist for SQLite; PostgreSQL baseline requires review.

## SQLite-specific assumptions
- SQLite schema is default; Postgres schema maintained separately.
- Some fields/types may differ; verify Postgres schema for WebAuthn models (recently added to SQLite only? Check postgres schema).

## Neon connection configuration
- Env var names only: `DATABASE_URL`, `DIRECT_URL`.
- Pooled URL (Neon pooler) for runtime; direct URL for migrations.
- `DIRECT_URL` derived from `DATABASE_URL` if not set.

## Migration safety
- Do not run `prisma db push` on production/Neon.
- Apply reviewed migrations with `npm run db:migrate:pg` after baseline verification.
- Backup before migration.

## Services Neon cannot host
- OCR workers, ClamAV, background jobs, file storage, cron, monitoring.

## Backup/rollback
- Full DB backup before migration; down-migration drops only new tables; rollback via restore.

## Blockers
- WebAuthn models added to SQLite schema; need ensure Postgres schema updated (verify).
- Neon connection strings not configured (owner must provide).
- No production secrets or deployments authorized.

No changes made. Stop and wait for owner.

## Critical finding
WebAuthnCredential and WebAuthnChallenge models exist in SQLite schema but are MISSING from schema.postgres.prisma. Postgres schema must be updated (owner-approved migration) before Neon use.

