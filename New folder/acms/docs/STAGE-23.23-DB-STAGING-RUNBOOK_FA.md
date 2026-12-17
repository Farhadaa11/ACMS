# ACMS Stage 23.23 — اجرای کنترل‌شدهٔ دیتابیس روی PostgreSQL آزمایشی

مبنا: Stage 23.22. این Stage کد جدیدی برای منطق کسب‌وکار ندارد؛ **ابزار اجرا و راستی‌آزمایی** دیتابیس را کامل می‌کند تا همهٔ مراحل DB روی PostgreSQL آزمایشی با یک دستور، لاگ‌شده و بدون ریسک Production انجام شود.

## صداقت دربارهٔ وضعیت
در محیطی که این ابزارها ساخته شد شبکه، PostgreSQL و PowerShell نبود. بنابراین:
- منطق خالص (parse schema، مقایسهٔ ساختار، ساخت SQL یتیم‌یاب، رد Production) با **۹ تست واحد واقعی** اجرا و پاس شد.
- اتصال واقعی به PostgreSQL، کوئری‌های کاتالوگ (`pg_indexes`، `pg_get_constraintdef`) و فایل `validate-db-staging.ps1` **اجرا نشده‌اند** (BLOCKED). هر خطای اجرا در `check-*` با کد خروج ۲ و برچسب ERROR گزارش می‌شود، نه PASS.

## فایل‌های جدید/تغییرکرده
- `scripts/db-schema-core.mjs` — هستهٔ خالص: parse schema، انتظارات FK/Index/Unique، مقایسه با کاتالوگ PostgreSQL، یتیم‌یاب.
- `scripts/check-pg-structure.mjs` (`npm run db:check:structure:pg`) — فقط‌خواندنی؛ جدول‌ها، کلیدهای خارجی (با `onDelete`)، ایندکس‌ها و یکتایی‌های **واقعی** PostgreSQL را با schema مقایسه می‌کند.
- `scripts/check-orphans.mjs` (`npm run db:check:orphans:pg`) — فقط‌خواندنی (`SET TRANSACTION READ ONLY`)؛ رکورد یتیم در فیلدهای بدون FK را می‌شمارد. فیلدهای مبهم (`providerId`، `photoDocumentId`، `receiptDocumentId`، `chatId`…) حدس زده نمی‌شوند و برای تصمیم مالک فهرست می‌شوند.
- `scripts/validate-db-staging.ps1` — اجراکنندهٔ دو‌فازی.
- `tests/db-schema-core.test.mjs` (در `test:infra`) و ۲ اسکریپت جدید در `package.json`.
- هر سه ابزار اجرا را در محیط `production` رد می‌کنند و رشتهٔ اتصال را چاپ نمی‌کنند. هیچ Migration SQL حدسی ساخته نشد؛ Baseline همچنان فقط از `prisma migrate diff` تولید می‌شود.

## اجرا روی سیستم شما (PowerShell، دستورها جدا)
پیش‌نیاز: `npm ci` انجام شده و Docker نصب است. رمز در هیچ فایلی ذخیره نمی‌شود.
```powershell
$pw = [guid]::NewGuid().ToString('N')
docker run -d --name acms-pg-staging -e POSTGRES_PASSWORD=$pw -e POSTGRES_DB=acms_staging_test -p 127.0.0.1:55432:5432 postgres:16
$env:DATABASE_URL = "postgresql://postgres:$pw@127.0.0.1:55432/acms_staging_test?schema=public"
```
(نسخهٔ ۱۶ فقط مثال است؛ پروژه نسخهٔ خاصی را اجباری نکرده. نسخهٔ `pg_dump` کلاینت باید ≥ نسخهٔ سرور باشد.)

فاز ۱ — اعتبارسنجی schema و تولید Baseline (سپس می‌ایستد):
```powershell
.\scripts\validate-db-staging.ps1
```
فایل `prisma\migrations\<timestamp>_init\migration.sql` را بازبینی کنید (همهٔ جدول‌ها، FK، ایندکس‌ها؛ نباید `DROP` باشد). سپس فاز ۲:
```powershell
.\scripts\validate-db-staging.ps1 -ReviewedBaseline
```
فاز ۲ به ترتیب: preflight، `migrate deploy`، `migrate status`، مقایسهٔ ساختار، بررسی یتیم‌ها. لاگ‌ها در `validation-results-db-stage23.23\` (بدون Secret).

## بعد از آن (هنوز دستی/نیازمند زیرساخت)
1. **انتقال داده:** روی DB خالی دوم و با داده نمایندهٔ بدون اطلاعات شخصی: `scripts/migrate-sqlite-to-postgres.ts` (ابتدا dry-run، سپس `--execute` با متغیرهای تأیید ذکرشده در سرآیند فایل)، بعد `npm run db:compare:pg`.
2. **ClamAV:** `docker run -d --name acms-clamav -p 127.0.0.1:3310:3310 clamav/clamav:stable`، سپس `$env:CLAMD_HOST='127.0.0.1'; $env:CLAMD_PORT='3310'; npm run check:antivirus` (فایل سالم و EICAR).
3. **Backup/Restore:** `npm run backup:pg` ← `backup:verify:pg` ← `backup:restore:pg` روی دیتابیس خالی **جداگانه**.
4. **هم‌زمانی Audit:** چند process هم‌زمان روی همین PostgreSQL (`scripts/backfill-audit-chain.ts` و تست رزرو `scripts/test-booking-concurrency.ts`).

## تصمیم مالک: ۵۳ فیلد بدون Foreign Key
پس از انتقال داده نمایندهٔ واقعی، `npm run db:check:orphans:pg` را بزنید. اگر همه ۰ بود، افزودن FK برای فیلدهای نگاشت‌شده امن است؛ در غیر این صورت ابتدا داده پاک‌سازی شود. افزودن FK یک Migration جدید (با `db:migration:create`) و تأیید جداگانه می‌خواهد و در این Stage عمداً انجام نشد.

## وضعیت
| بخش | وضعیت |
|---|---|
| ابزار راستی‌آزمایی ساختار و یتیم‌ها | آماده؛ منطق PASS (۹ تست)، اجرای واقعی BLOCKED |
| اجرای Baseline/Migration/ClamAV/Backup/هم‌زمانی | **BLOCKED** (نیاز به زیرساخت) |
| `validate-db-staging.ps1` | اجرا/نحو‌سنجی نشده (PowerShell نبود) |
| Production | ممنوع |
