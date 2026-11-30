# گزارش Stage 23.15 — معماری Portable PostgreSQL

## مبنای کار و مقایسه نسخه‌ها

نسخهٔ مبنا `ACMS-stage23.14-migration-execution-guards.zip` بود. آرشیو قبلی `ACMS-stage23.14-neon-postgresql-no-docker.zip` نیز به‌عنوان مشتق Stage 23.14 بررسی شد، اما مبنای اصلی حفظ شد تا وابستگی‌های ارائه‌دهنده وارد معماری نشوند. نسخه‌های Stage 23.4 تا Stage 23.14 از نظر آرشیو بررسی شدند:

| نسخه | تمرکز نسخه طبق نام بسته | فایل‌های داخل ZIP | مدل‌های PostgreSQL | migration.sql |
|---|---|---:|---:|---:|
| 23.4 | هم‌زمانی انتقال هویت | 348 | 51 | 0 |
| 23.5 | سخت‌سازی انتقال هویت | 349 | 51 | 0 |
| 23.6 | RBAC و حداقل دسترسی | 350 | 51 | 0 |
| 23.7 | زیرساخت انتقال به PostgreSQL | 355 | 51 | 0 |
| 23.8 | آماده‌سازی lockfile | 358 | 51 | 0 |
| 23.9 | سخت‌سازی اعتبارسنجی lockfile | 359 | 51 | 0 |
| 23.10 | سازگاری منبع lockfile | 359 | 51 | 0 |
| 23.11 | اعتبارسنجی سخت‌گیرانه lockfile | 361 | 51 | 0 |
| 23.12 | guardهای محیط Production | 363 | 51 | 0 |
| 23.13 | ایمنی Migration | 366 | 51 | 0 |
| 23.14 | guard اجرای Migration | 368 | 51 | 0 |

در تمام نسخه‌های بررسی‌شده schema PostgreSQL با ۵۱ مدل وجود داشت، اما هیچ‌کدام `prisma/migrations/*/migration.sql` نداشتند. بنابراین Stage 23.14 آخرین مبنای معتبر انتخاب شد و قابلیت‌های قبلی حفظ شدند؛ Migration SQL ساختگی ایجاد نشد.

## تغییرات Stage 23.15

1. معماری از نام/دامنه Neon مستقل شد؛ هیچ reference به Neon در کد runtime، schema یا scripts باقی نمانده است. راهنمای Neon صرفاً یک راهنمای مقصد است.
2. `DATABASE_URL` برای runtime و `DIRECT_URL` اختیاری برای endpoint مستقیم Prisma CLI/Migration استفاده می‌شود. اگر endpoint مستقیم جداگانه‌ای وجود نداشته باشد، ابزارهای ACMS مقدار `DIRECT_URL` را از `DATABASE_URL` می‌گیرند.
3. PostgreSQL پیش‌فرض `dev`, `build` و Prisma generate شد؛ SQLite فقط با انتخاب صریح باقی مانده است.
4. loader محیطی بدون dependency جدید، فایل‌های `.env`, `.env.<environment>`, `.env.local` و `.env.<environment>.local` را پشتیبانی می‌کند؛ متغیرهای تزریق‌شده از هاست/CI اولویت دارند.
5. چهار template محیطی Development/Test/Staging/Production اضافه شد. `.env` واقعی در ZIP قرار ندارد و در `.gitignore` است.
6. اعتبارسنجی Production، placeholder secretها را رد می‌کند و TLS صریح (`require`, `verify-ca`, `verify-full`) را می‌خواهد.
7. preflight پیش از `migrate deploy/status`، مقصد واقعی را از اتصال مستقیم بررسی می‌کند، نام دیتابیس/schema را با URL تطبیق می‌دهد، جدول‌ها و `_prisma_migrations` را می‌خواند، migrationهای pending را تشخیص می‌دهد و از replay کردن initial migration روی دیتابیس پرشده جلوگیری می‌کند.
8. Migrationهای دارای DROP/TRUNCATE/DELETE/UPDATE یا تغییر نوع ستون به تأیید صریح و target-specific نیاز دارند.
9. ساخت Migration بعدی فقط در Development و با opt-in انجام می‌شود؛ Migrationهای قدیمی بازنویسی نمی‌شوند.
10. Backup PostgreSQL از endpoint مستقیم استفاده می‌کند؛ `pg_dump`/`pg_restore` پارامترهای TLS استاندارد libpq را پشتیبانی می‌کنند. Restore به دیتابیس خالی محدود شده، از `--clean` استفاده نمی‌کند و با `--single-transaction` اجرا می‌شود.
11. ابزار read-only مقایسهٔ تعداد رکوردهای ۵۱ مدل و تعریف/اعتبارسنجی Foreign Keyها اضافه شد.
12. `db:push` قدیمی با guard به SQLite محدود شد و در Production مسدود است.
13. مستندات عمومی PostgreSQL، نگهداری Migration، Neon، Backup/Restore و انتقال به سرور ایران/خارج اضافه یا به‌روزرسانی شدند.

## آنچه تغییر نکرد

- منطق تجاری و routeهای ACMS، احراز هویت، نقش‌ها، مجوزها و مدل‌های داده بازنویسی نشدند.
- schema داده در ۵۱ مدل بین SQLite و PostgreSQL از نظر مدل/فیلد/روابط/ایندکس‌ها همچنان parity دارد؛ تفاوت datasource و `directUrl` از مقایسهٔ datamodel کنار گذاشته شده است.
- هیچ دیتابیس، جدول، رکورد یا Production تغییر نکرد.
- Dockerfile، docker-compose یا dependency مربوط به Docker اضافه نشده است.

## تست‌های واقعاً اجراشده

- `npm run test:infra`: **72/72 PASS**.
- `node --experimental-strip-types --test tests/production-db-config.test.ts`: **3/3 PASS**.
- `npm run readiness`: **53 PASS، 0 Errors، 3 Warnings**.
- `node --check` برای فایل‌های MJS تغییرکرده: PASS.
- `node --experimental-strip-types --check` برای فایل‌های TypeScript عملیاتی تغییرکرده: PASS.
- بررسی source archive: parity مدل‌ها در ۵۱ مدل؛ هیچ فایل `migration.sql` در نسخه‌های Stage 23.4 تا 23.14 وجود نداشت.
- بررسی جست‌وجوی کد: بدون Neon-specific reference در runtime/schema/scripts.

## محدودیت‌های مسدودکنندهٔ تحویل نهایی Production

1. `node_modules` و `package-lock.json` در نسخهٔ ورودی نبودند.
2. تلاش برای دسترسی به npm registry با خطای DNS `EAI_AGAIN` شکست خورد؛ بنابراین Prisma CLI 5.22.0 و `tsx` نصب نشدند.
3. `npm test` اجرا نشد: `tsx: not found` (exit 127).
4. `npm run build` در prebuild متوقف شد: `@vladmandic/face-api` نصب نیست.
5. تولید baseline با Prisma CLI اجرا نشد: local Prisma CLI نصب نیست. در نتیجه `prisma/migrations` و `migration.sql` عمداً خالی/غایب مانده‌اند.
6. ابزارهای `pg_dump`, `pg_restore` و PostgreSQL محلی در محیط حاضر نبودند؛ Restore واقعی و مقایسهٔ دو دیتابیس اجرا نشد.
7. Connection String واقعی یا دسترسی Neon/PostgreSQL staging ارائه نشده است؛ اتصال، Migration، Backup و Restore واقعی اجرا نشده‌اند.

به‌دلیل این محدودیت‌ها، این ZIP نسخهٔ توسعه‌ایِ آماده‌سازی معماری و guardهاست، نه تأییدیهٔ Production. پیش از deploy باید روی محیطی با دسترسی npm، نصب تمیز، تولید/بازبینی/commit baseline و یک دیتابیس staging خالی، Prisma validate/generate، Migration deploy، Build و Restore واقعی انجام شود.

## فرمان بعدی برای تکمیل Migration اولیه

```bash
npm install
npm run db:generate:pg
npm run db:validate:pg
ACMS_ALLOW_CREATE_PG_BASELINE=1 \
ACMS_PG_BASELINE_TARGET=disposable \
npm run db:baseline:pg
```

SQL تولیدشده را بازبینی و در Git commit کنید. سپس فقط روی PostgreSQL staging خالی:

```bash
npm run db:preflight:pg
npm run db:migrate:pg
```

اگر دیتابیس Neon فعلی از قبل جدول و داده دارد، initial migration را روی آن اجرا نکنید؛ ابتدا schema را دقیقاً تطبیق دهید و سپس با `prisma migrate resolve --applied <migration-name>` فقط تاریخچهٔ baseline را ثبت کنید. این مرحلهٔ metadata-write باید پس از Backup و با تأیید صریح اپراتور انجام شود.
