# ACMS — PostgreSQL Production Runbook

برای معماری مستقل از سرویس‌دهنده، راهنمای `docs/POSTGRESQL_PORTABILITY_FA.md` را ببینید؛ راهنمای Neon فقط یک نمونهٔ ارائه‌دهنده است: `docs/NEON_SETUP_FA.md`. این پروژه از Prisma 5.22 استفاده می‌کند؛ `directUrl` در `prisma/schema.postgres.prisma` تنظیم شده است.

## 1. Development with PostgreSQL (no Docker)

After copying `.env.example` to a local environment file, installing dependencies, and reviewing the initial migration, run:

```bash
npm install
npm run db:generate:pg
npm run db:check:pg
npm run dev:pg
```

The legacy SQLite schema remains available via `npm run db:generate:sqlite` and `npm run setup:sqlite`. These commands are opt-in and must never be used with a PostgreSQL URL.

## 2. PostgreSQL staging

Set `DATABASE_URL` to the runtime PostgreSQL URL. If the provider exposes a separate pooler and direct endpoint, set `DIRECT_URL` to the direct endpoint for Prisma CLI and migrations; otherwise `DIRECT_URL` falls back to `DATABASE_URL`. Validate the production schema:

```bash
NODE_ENV=production npm run db:validate:pg
NODE_ENV=production npm run db:generate:pg
```

Create and review migrations in staging before production. Do not use `prisma db push` against the production database.

## 2.1 Initial PostgreSQL baseline (disposable staging only)

The repository does not ship a hand-written baseline migration. Generate it from the PostgreSQL Prisma schema with the locally installed Prisma CLI, explicit opt-in flags, and a disposable/staging acknowledgement:

```bash
ACMS_ALLOW_CREATE_PG_BASELINE=1 \
ACMS_PG_BASELINE_TARGET=disposable \
DATABASE_URL='postgresql://USER:PASSWORD@HOST:5432/acms_staging?sslmode=require' \
DIRECT_URL='postgresql://USER:PASSWORD@HOST:5432/acms_staging?sslmode=require' \
npm run db:baseline:pg
```

Review `prisma/migrations/*/migration.sql` before applying it. The generator does not connect to `DATABASE_URL`; it generates SQL from the schema. Apply only to an empty disposable PostgreSQL database. For an existing database, do not run the generated create-table migration blindly; schema reconciliation and migration resolution require a separate reviewed procedure.

Run `npm run test:infra` for dependency-free guard tests and `npm run readiness` for source/configuration checks. The real Prisma CLI and database must still be tested in staging.

## 3. Production deployment

```bash
NODE_ENV=production npm run db:preflight:pg
NODE_ENV=production npm run db:status:pg
NODE_ENV=production npm run db:migrate:pg
NODE_ENV=production npm run build
npm start
```

`build` explicitly generates the PostgreSQL Prisma Client before running `next build`. Production environment validation requires `DATABASE_URL`; `DIRECT_URL` is optional and defaults to `DATABASE_URL` when no separate direct endpoint is used. Production PostgreSQL URLs must explicitly enable TLS.

## 4. SQLite → PostgreSQL migration

Use `scripts/migrate-sqlite-to-postgres.ts` only after a verified backup and a staging rehearsal. It is dry-run by default. Execute mode requires all of the following: `ACMS_ALLOW_SQLITE_TO_PG_MIGRATION=1`, `ACMS_PG_MIGRATION_TARGET=disposable`, `ACMS_SQLITE_SOURCE_FROZEN=1` (operator attests that writes to the SQLite source have stopped), and `ACMS_PG_MIGRATION_CONFIRM_TARGET=host:port/database` matching the parsed destination URL exactly. It refuses `NODE_ENV=production`, system PostgreSQL databases, empty/in-memory SQLite URLs, and malformed PostgreSQL URLs. It verifies SQLite/PostgreSQL schema parity, stable model IDs, and preflights every destination model count before writing. After copying, it compares destination counts with the initial source snapshot and checks whether source row counts drifted during the run. This row-count check does not detect updates that preserve counts; source writes must remain frozen. The entire PostgreSQL target model set must be empty; `--allow-nonempty` is rejected. A failed partial copy must not be rerun against the partially populated target; recreate the disposable staging target after operator review. Never run the execute mode directly against production.

Example for a disposable target named `acms_staging` on `localhost:5432` (replace with the exact host, port, and database of the isolated test target):

```bash
ACMS_ALLOW_SQLITE_TO_PG_MIGRATION=1 \
ACMS_PG_MIGRATION_TARGET=disposable \
ACMS_SQLITE_SOURCE_FROZEN=1 \
ACMS_PG_MIGRATION_CONFIRM_TARGET=localhost:5432/acms_staging \
SQLITE_SOURCE_URL='file:./dev.db' \
DATABASE_URL='postgresql://USER:PASSWORD@localhost:5432/acms_staging' \
npx tsx scripts/migrate-sqlite-to-postgres.ts --execute
```

Do not run this example until the source backup is verified and the destination has been independently confirmed as disposable.

## 5. Connection policy

- Use a dedicated PostgreSQL role for ACMS.
- Use TLS (`sslmode=require` or a stricter mode supported by the provider).
- Keep both `DATABASE_URL` and `DIRECT_URL` out of Git. `.env` and `.env.*` are ignored; `.env.example` is retained.
- Prefer a connection pooler when the hosting platform requires it.
- Keep backups and restore procedures separate from the application host.
- Run migrations as a deployment step, not on every application startup.

## قیدهای تقویم و نوبت‌دهی (فقط Staging، پس از baseline)

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/postgres-constraints/001_calendar_uniqueness.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/postgres-constraints/002_calendar_integrity.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/postgres-constraints/003_document_version_uniqueness.sql
npx tsx scripts/test-booking-concurrency.ts --yes-write-test-data   # فقط staging
```

- `001`: ایندکس‌های یکتای جزئی برای تعطیلی سراسری/شعبه‌ای و بازهٔ نوبت.
- `002`: یک رزرو فعال برای هر (بازه، کاربر)، سقف ظرفیت با تریگر و قفل ردیف، و ردّ ساخت بازه در روز تعطیل. **هنوز روی PostgreSQL واقعی اجرا نشده است.**
- ایندکس‌ها و تریگرها در `schema.prisma` بیان‌پذیر نیستند؛ `prisma migrate diff` ممکن است آن‌ها را drift نشان دهد.

## قید 004 — Workflow / Assignment / SLA (Stage 30–32)
`prisma/postgres-constraints/004_workflow_assignment_sla.sql`: یکتایی «یک تخصیص فعال» و «یک Workflow فعال» برای هر پرونده، CHECKها، FK به پرونده/کاربر (NOT VALID)، و تریگر تغییرناپذیری نسخهٔ منتشرشده. فقط روی Staging و پس از baseline اجرا شود. **NOT VERIFIED** — روی PostgreSQL واقعی اجرا نشده است.

`prisma/postgres-constraints/005_payment_invoice_fk.sql`: کلید خارجی `Payment.invoiceId → Invoice.id` (RESTRICT، با `NOT VALID` برای دادهٔ موجود؛ پیش از `VALIDATE` تعداد یتیم‌ها باید ۰ باشد). NOT VERIFIED — روی PostgreSQL واقعی اجرا نشده است.
