# PostgreSQL Migration & Recovery — ACMS Production

Status: verified locally on disposable PostgreSQL 16 (2026-12-13). Applies to the Docker production
deployment (`compose.yaml`, services `db`/`app`/`clamav`). Companion docs:
`docs/VPS-PRODUCTION-DEPLOYMENT.md` (ordering), `docs/PRODUCTION-BACKUP-RESTORE.md` (backup side).

## 1. Canonical schema & migration baseline

- Runtime provider is **PostgreSQL**. Three schema files exist and must stay in parity
  (75 models each, verified identical model/field sets; `prisma migrate validate` passes):
  `prisma/schema.postgres.prisma` (build/production source), `prisma/postgresql/schema.prisma`,
  and `prisma/schema.prisma` (switchable via `scripts/generate-prisma.mjs`).
- Canonical migration history lives in **`prisma/migrations/`** with
  `migration_lock.toml` → `provider = "postgresql"` and a single baseline:
  `20261213101335_init/migration.sql` (**75 `CREATE TABLE`**, no `DROP`/`DELETE`,
  65,071 bytes; includes `ConsularRequest.assignedOffice DEFAULT 'تهران'` and
  `Consulate.country DEFAULT 'افغانستان'`).
  The older `prisma/postgresql/migrations/20250101000000_init` is **not** canonical
  (it lacks those two defaults) — do not deploy from it.
- The six SQLite development migrations were moved to **`prisma/sqlite-migrations/`**
  (preserved, dev-only; do not apply to PostgreSQL).
- Provider resolution and guards: `scripts/db-production.mjs` (`db:validate:pg`,
  `db:migrate:pg`, `db:status:pg`, `db:preflight:pg`, `db:check:pg`), `scripts/db-provider.mjs`,
  `lib/prisma-migration-guard.mjs`. The guard refuses to run PostgreSQL migrations against a
  non-PostgreSQL `DATABASE_URL` and vice-versa.

## 2. ⚠ Known deployment gap: the app image cannot self-migrate

As built today, the runtime image contains only `validate-production-env.mjs` +
`env-bootstrap.mjs` from `scripts/`, **no `prisma/` directory and no migration tooling**, and
`docker/app-entrypoint.sh` only validates the environment before `exec node server.js`.
Therefore migrations must be applied **externally, before (or while) the stack starts** —
see §3.2. The app's `/api/health` database check will report failure against an unmigrated DB
until this step is done.

Recommended future fix (separate approved change): copy `prisma/` + the guarded deploy into the
runner image and run `db-production.mjs deploy` in the entrypoint before `server.js`.

## 3. Fresh-database deployment (empty PostgreSQL)

### 3.1 Prerequisites

- PostgreSQL 16 reachable with TLS (`sslmode=require`); in Compose, service `db` serves a
  self-signed cert (SANs `db, localhost, 127.0.0.1`) generated at first init into volume
  `acms_pgtls`. The app encrypts traffic but does **not** verify the self-signed cert's identity
  — acceptable only on the private Compose network; with a CA-issued cert, verification is automatic.
- Real secrets in `.env.production` (see `docs/VPS-PRODUCTION-DEPLOYMENT.md` §2). Never commit it.

### 3.2 Apply the baseline (operator-run, outside the app container)

From a workstation or host shell that has Node 22 + the repo checkout, with the database
reachable (on the VPS: run inside the Compose network via a one-off container, or temporarily
expose `db` on loopback only — `127.0.0.1:15432` — during bootstrap, then remove the mapping):

```bash
export DATABASE_URL='postgresql://acms_user:<PASSWORD>@<HOST>:5432/acms_production?schema=public&sslmode=require&connect_timeout=15'
export DIRECT_URL="$DATABASE_URL"
npm ci
npm run db:generate:pg
npm run db:preflight:pg        # target identity + provider guard; must pass
npm run db:migrate:pg          # guarded `prisma migrate deploy` — applies 20261213101335_init only
npm run db:status:pg           # expect: Database schema is up to date!
npm run db:check:pg            # read-only connectivity sanity check
```

One-off-container equivalent on the VPS (no host Node needed):

```bash
docker run --rm --network acms_acms-internal \
  -v "$PWD":/app -w /app \
  -e DATABASE_URL='postgresql://acms_user:<PASSWORD>@db:5432/acms_production?schema=public&sslmode=require&connect_timeout=15' \
  -e DIRECT_URL='postgresql://acms_user:<PASSWORD>@db:5432/acms_production?schema=public&sslmode=require&connect_timeout=15' \
  public.ecr.aws/docker/library/node:22-bookworm-slim \
  sh -c 'npm ci --no-audit --no-fund && npm run db:migrate:pg && npm run db:status:pg'
```

Verified disposable result (2026-12-13): fresh `acms_prod_like` DB → `1 migration found`,
`20261213101335_init` applied, status up-to-date, `db:check:pg` PASS.

### 3.3 Apply PostgreSQL constraints (after baseline, every fresh install)

`prisma/postgres-constraints/001…013.sql` add idempotent managed objects (FKs/keys/index
guards) that intentionally go beyond what Prisma generates. Apply with
`docker/postgres/apply-constraints.sh` (requires `PGPASSWORD`; applies sorted `0*.sql`,
`ON_ERROR_STOP=1`; excludes the legacy `mobile-auth/` subdirectory):

```bash
docker run --rm --network acms_acms-internal \
  -v "$PWD/prisma/postgres-constraints:/constraints:ro" \
  -v "$PWD/docker/postgres/apply-constraints.sh:/apply-constraints.sh:ro" \
  -e PGPASSWORD='<PASSWORD>' -e PGHOST=db -e PGDATABASE=acms_production \
  acms-postgres:16-tls sh /apply-constraints.sh
```

Re-running is safe (idempotent; verified). **Do not** regenerate a Prisma baseline from a
constraint-hardened database without diffing — the drift is intentional.

## 4. Day-2 migrations (upgrades)

1. **Backup first** (`docs/PRODUCTION-BACKUP-RESTORE.md` §2) and verify it.
2. Create the migration on a dev checkout: `npm run db:migration:create` (guarded wrapper) —
   review the generated SQL by hand; never edit an already-applied migration file.
3. Deploy: `npm run db:migrate:pg` (§3.2 env), then constraints if the change ships any,
   then `db:status:pg` + `db:check:pg`.
4. Roll the app: `docker compose -f compose.yaml build app && docker compose up -d app`
   (entrypoint re-validates env; migration state is external).

**Forbidden in production:** `prisma migrate reset`, `prisma db push`, `migrate dev` against the
production URL, or applying the SQLite migrations under `prisma/sqlite-migrations/`.

## 5. Recovery

- **Bad deploy / failed migration:** PostgreSQL DDL is transactional, so a failed migration
  rolls back atomically; fix the cause and re-run `db:migrate:pg`. If *data* was damaged,
  restore the pre-deploy encrypted backup into a **scratch database**, verify, then swap
  (full procedure in `docs/PRODUCTION-BACKUP-RESTORE.md` §4). Never restore over production
  without a verified scratch drill and a fresh pre-restore backup of the current state.
- **Total loss:** provision empty PG16 → §3.2 baseline → §3.3 constraints → restore latest
  backup (§4 of backup doc) → re-apply constraints (idempotent) → start app → `/api/health`.
- **Storage volume** (`acms_storage`: encrypted documents/media) is **not** in the DB backup;
  back it up separately (§5 of backup doc) or identity documents will be unrecoverable
  even with a perfect database restore.

## 6. Verification queries (read-only)

```sql
SELECT count(*) FROM information_schema.tables WHERE table_schema='public';  -- 76 = 75 app + _prisma_migrations
SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY started_at;
```
