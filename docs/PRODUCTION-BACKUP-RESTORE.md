# Production Backup & Restore — ACMS

Status: procedure verified end-to-end on a disposable PostgreSQL 16 (2026-12-13):
container `pg_dump` → encrypted archive → decrypt → `pg_restore` into a scratch database
(76 tables incl. `_prisma_migrations`, 1 applied migration) → constraints re-applied.
Wrong-key and tampered-ciphertext cases were verified to be rejected.

## 1. What is (and is not) covered

| Asset | Covered by `backup:pg`? | Mechanism |
|---|---|---|
| PostgreSQL database (all citizen/staff/finance records) | ✔ | `pg_dump` custom format → AES-encrypted `.pg.enc` |
| File storage volume `acms_storage` (encrypted identity docs, photos, videos, receipts) | ✘ **separate backup required (§5)** | volume tar + external encryption |
| TLS private keys (`acms_pgtls`), ClamAV DB (`acms_clamav_db`) | ✘ | regenerable (certs) / re-downloadable (definitions) — no data loss |
| `.env.production` secrets | ✘ (by design) | store secrets separately from backups; a backup without `BACKUP_ENC_KEY` is unrecoverable — keep the key in a different secure location from the archives |

## 2. Taking a backup

Tooling: `scripts/backup-postgres.ts` (`npm run backup:pg`) — runs `pg_dump`, verifies the
`PGDMP` magic and a non-empty `pg_restore --list`, then encrypts via `lib/backup-stream.mjs`
(`BACKUP_ENC_KEY`, minimum 16 bytes — **use ≥32 random bytes**) into
`storage/backups/acms-postgres-<timestamp>-<rand>.pg.enc` (dir mode `0700`). It logs the target
identity and **modifies no database objects**.

Requirements: `pg_dump`/`pg_restore` (PostgreSQL 16) on the executing host, plus
`DATABASE_URL` (or `DIRECT_URL`) and `BACKUP_ENC_KEY` in the environment
(`scripts/env-bootstrap.mjs` / `.env.production`).

On the VPS (no host PostgreSQL client assumed), run it from a maintenance container on the
Compose network (same pattern as migrations):

```bash
docker run --rm --network acms_acms-internal \
  -v "$PWD":/app -w /app \
  -v acms_backups:/app/storage/backups \
  -e DATABASE_URL='postgresql://acms_user:<PASSWORD>@db:5432/acms_production?schema=public&sslmode=require&connect_timeout=15' \
  -e BACKUP_ENC_KEY='<BACKUP_ENC_KEY>' \
  public.ecr.aws/docker/library/node:22-bookworm-slim \
  sh -c 'apt-get update && apt-get install -y --no-install-recommends postgresql-client-16 \
         && npm ci --no-audit --no-fund && npm run backup:pg'
```

(Verified alternative used locally: `docker exec <db> pg_dump -Fc` → `docker cp` out →
encrypt on the operator host with `lib/backup-stream.mjs`. Either way, the plaintext dump
must exist only transiently, on encrypted media, and be deleted after encryption.)

Then **copy the `.pg.enc` off-host** (object storage / second machine). A backup that lives
only on the VPS protects against database corruption, not host loss.

## 3. Verifying a backup

```bash
npm run backup:verify:pg    # decrypts with BACKUP_ENC_KEY, checks PGDMP magic + pg_restore --list entries
```

Expect `PASS … archiveEntries=<n>`. Any failure (wrong key, truncation, tamper) is a hard stop:
do not rely on that archive. Keep at least the last two verified backups.

## 4. Restoring

1. **Drill first (always):**
   ```bash
   # create a SCRATCH database, never production, e.g. acms_restore_drill
   npm run backup:restore:pg   # restore-postgres-backup.ts — decrypts + pg_restore into the target you name
   ```
   Verify table count (76 incl. `_prisma_migrations`), `db:status:pg` against the scratch DB,
   re-apply constraints (`docs/POSTGRESQL-MIGRATION-AND-RECOVERY.md` §3.3, idempotent), spot-check rows.
2. **Real restore:** stop the app (`docker compose stop app`), take a fresh pre-restore backup
   of the current (possibly damaged) state, restore (§4.1 target = production DB), re-apply
   constraints, start the app, check `/api/health` (detailed mode with `CRON_SECRET` bearer),
   and only then reopen traffic.

`database.dump` plaintext appears transiently during restore — ensure no other process can
read it (0700 work dir is enforced by the scripts), and prefer restoring inside the maintenance container.

## 5. Storage-volume backup (documents/media)

`acms_storage` holds AES-encrypted blobs whose keys live in `.env.production`
(`DOC_ENC_KEY` etc.) — the volume without the env secrets is opaque, and the DB without the
volume loses the documents themselves. Back up both together:

```bash
docker run --rm -v acms_acms_storage:/src:ro -v "$PWD/backups":/dst \
  public.ecr.aws/docker/library/node:22-bookworm-slim \
  sh -c 'tar czf /dst/storage-$(date +%F).tar.gz -C /src .'
# then encrypt the tarball off-host (e.g. restic/age with a key stored separately) and copy off-host
```

## 6. Schedule & retention (recommended)

- Daily automated `backup:pg` + storage tarball via systemd timer/cron on the VPS; copy off-host same night.
- Retain ≥7 daily + ≥4 weekly archives; test-restore monthly (drill §4.1) and after every migration.
- Alert on backup failure (non-zero exit / missing `PASS` log) — silent backup failure is the
  classic unrecoverable-incident precursor. `/api/health` (detailed) reports backup-storage state.
- Rotate `BACKUP_ENC_KEY` only together with re-encrypting retained archives; old archives
  remain decryptable only with their original key.
