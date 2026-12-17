# ACMS Operations Runbook

## Health check

`GET /api/health` returns `200` only when the database and required storage directories are available and writable. The response contains no secrets.

## PostgreSQL deployment

1. Install from the reviewed lockfile (`npm ci`). If no lockfile exists yet, create and review one with `npm install` before production use.
2. Set `DATABASE_URL`; set `DIRECT_URL` only when a separate direct/unpooled endpoint is provided.
3. Run `npm run db:generate:pg` and `npm run db:validate:pg`.
4. Run `npm run db:preflight:pg` and review the exact target, tables, and migration history.
5. Review pending migration SQL. Potentially destructive migrations require target-specific explicit approval flags.
6. Run `npm run db:migrate:pg` as a controlled deployment step; never run migrations automatically on application startup.
7. Run `npm run build`, start the app, and verify `/api/health` and core ACMS workflows.

## Backup and restore

PostgreSQL backups are created with `npm run backup:pg`: `pg_dump` custom format is validated with `pg_restore --list` and encrypted as a stream with the dedicated `BACKUP_ENC_KEY`. `pg_dump` and `pg_restore` must be installed on the operator host; set `PG_DUMP_BIN`/`PG_RESTORE_BIN` if they are not on PATH. Verify encrypted PostgreSQL archives with `npm run backup:verify:pg -- <backup.pg.enc>`. Restore is intentionally restricted to a newly created empty disposable database by `scripts/restore-postgres-backup.ts`; it never runs `--clean` and refuses non-empty targets. Production recovery requires a separately approved runbook, stopping writes, a fresh pre-restore backup, and an explicit operator decision.

## Restore policy

Never restore over a populated database as part of routine deploy. For migration between providers, restore to a new empty database, validate data and relations, then perform a controlled cutover. Keep the source read-only until the new service is verified.

## Production gates

- `npm ci`
- `npm run db:generate:pg`
- `npm run db:validate:pg`
- `npm run db:preflight:pg`
- `npm run db:migrate:pg`
- `npm run readiness`
- `npm run test:infra` and the complete `npm test`
- `npm run build`
- `GET /api/health` must return HTTP 200
- Verify at least one recent encrypted backup and a tested restore drill

Never print connection strings, encryption keys, session secrets, OTP secrets, or bot tokens in CI logs.
