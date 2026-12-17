# راهنمای نمونه اتصال ACMS به Neon PostgreSQL

این فایل فقط راهنمای تنظیم یک سرویس‌دهنده است. معماری، schema و Migrationهای ACMS به Neon وابسته نیستند؛ برای هر PostgreSQL استاندارد از `docs/POSTGRESQL_PORTABILITY_FA.md` استفاده کنید.

## ۱. دریافت Connection String

در پنل Neon دو اتصال دریافت کنید:

- اتصال pooled برای `DATABASE_URL` و runtime برنامه (معمولاً hostname شامل `-pooler`).
- اتصال direct برای `DIRECT_URL` و Prisma CLI/Migration (hostname بدون `-pooler`).

هر دو باید به همان database و schema متصل شوند و TLS فعال داشته باشند. رمز را در Git یا پیام گفتگو قرار ندهید.

## ۲. تنظیم محیط

`.env.example` را به `.env` یا فایل محیطی مناسب کپی کنید و فقط در سیستم/Secret Manager خودتان مقادیر واقعی را وارد کنید:

```dotenv
DATABASE_URL="postgresql://USER:URL_ENCODED_PASSWORD@YOUR_POOLER_HOST:5432/DB_NAME?sslmode=require&connect_timeout=15"
DIRECT_URL="postgresql://USER:URL_ENCODED_PASSWORD@YOUR_DIRECT_HOST:5432/DB_NAME?sslmode=require&connect_timeout=15"
ACMS_DB_PROVIDER="postgresql"
```

این مقادیر نمونه‌اند و قابل اتصال نیستند. اگر از endpoint مستقیم برای runtime استفاده می‌کنید و pooler ندارید، می‌توانید `DIRECT_URL` را خالی بگذارید؛ ابزارهای ACMS از `DATABASE_URL` استفاده می‌کنند.

## ۳. نصب و بررسی بدون تغییر دیتابیس

```bash
npm install
npm run db:generate:pg
npm run db:validate:pg
npm run db:check:pg
npm run db:preflight:pg
```

`db:check:pg` فقط `SELECT 1` اجرا می‌کند. `db:preflight:pg` جدول‌ها و تاریخچهٔ Migration مقصد را می‌خواند و چیزی را تغییر نمی‌دهد.

## ۴. Migration

در آرشیو Stage 23.14 تاریخچهٔ Migration اولیه وجود نداشت. پس از نصب Prisma CLI، baseline را فقط به‌صورت فایل SQL و با دستور زیر تولید کنید:

```bash
ACMS_ALLOW_CREATE_PG_BASELINE=1 \
ACMS_PG_BASELINE_TARGET=disposable \
npm run db:baseline:pg
```

SQL تولیدشده را بازبینی و commit کنید. برای اولین ایجاد schema فقط روی branch آزمایشی خالی:

```bash
npm run db:preflight:pg
npm run db:migrate:pg
```

اگر branch از قبل جدول یا داده دارد، Migration اولیه را اجرا نکنید. ابتدا schema parity را بررسی کنید و فقط در صورت تطابق کامل، روش baseline کردن تاریخچه با `prisma migrate resolve --applied` را طبق راهنمای عمومی انجام دهید.

## ۵. انتقال به سرویس‌دهنده دیگر

از Backup/Restore استاندارد PostgreSQL (`pg_dump` و `pg_restore`) استفاده کنید، سپس `DATABASE_URL` و در صورت نیاز `DIRECT_URL` را به endpoint جدید تغییر دهید. راهنمای کامل، preflight، جلوگیری از Migration مخرب، backup، restore و cutover در `docs/POSTGRESQL_PORTABILITY_FA.md` است.

**هیچ مرحله‌ای از این راهنما به‌صورت خودکار دیتابیس واقعی را تغییر نمی‌دهد.** اجرای Migration یا Restore نیازمند انتخاب و تأیید صریح مقصد است.
