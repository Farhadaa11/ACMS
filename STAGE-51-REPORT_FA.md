# گزارش مرحلهٔ ۵۱ — زیرساخت مهاجرت امن PostgreSQL

تاریخ بررسی: ۲۰۲۶-۱۱-۲۷  
نسخهٔ پایه: `ACMS-stage50B-merged.zip`

## وضعیت

**Stage 51: آماده‌سازی و اعتبارسنجی ایستا انجام شد؛ تولید و اجرای Migration واقعی مسدود/در انتظار محیط توسعهٔ دارای وابستگی و PostgreSQL است.**

هیچ SQL مهاجرتی به‌صورت دستی یا حدسی ساخته نشده و هیچ دیتابیسی تغییر نکرده است.

## یافته‌های مستقیم از سورس

- Schema اصلی SQLite: `prisma/schema.prisma`
- Schema هدف PostgreSQL: `prisma/schema.postgres.prisma`
- `scripts/prisma-schema-parity.mjs` امکان مقایسهٔ کامل datamodel دو فایل را دارد.
- مقایسهٔ مستقیم دو Schema فعال با تابع پروژه نتیجهٔ `equal: true` داد.
- `prisma/schema.sqlite-source.prisma` یک نسخهٔ قدیمی‌تر/مجزا است و با Schema PostgreSQL برابر نیست؛ در مقایسهٔ Stage 51 نباید به‌جای `schema.prisma` استفاده شود.
- ابزارهای ایجاد baseline، preflight، deploy، status، بررسی SQL مخرب و حفاظت از مقصد از قبل در پروژه وجود دارند.
- پوشهٔ `prisma/migrations` در نسخهٔ ورودی وجود نداشت.

## تست‌های اجراشده در این محیط

فرمان:

```powershell
node --test tests/migration-safety.test.mjs tests/pg-infra.test.mjs tests/db-production-guard.test.mjs tests/portable-postgres.test.mjs tests/production-env.test.mjs
```

نتیجه: **۵۸ موفق، ۰ ناموفق، ۰ ردشده**.

همچنین سلامت ZIP ورودی با `unzip -t` تأیید شد.

## محدودیت‌های تأیید

- `node_modules` در بسته موجود نبود.
- Prisma CLI محلی نصب نبود.
- PostgreSQL، `psql` و Docker در محیط اجرای فعلی در دسترس نبودند.
- بنابراین `prisma validate`، `prisma migrate diff`، تولید baseline واقعی، `migrate deploy` و تست اتصال واقعی اجرا نشدند.
- این گزارش ادعای موفقیت Build، مهاجرت واقعی یا انتقال داده ندارد.

## اجرای کنترل‌شده روی Windows / PowerShell

**این فرایند فقط برای یک دیتابیس PostgreSQL خالی و دورریختنی staging است. روی دیتابیس عملیاتی یا دیتابیس دارای داده اجرا نکنید.**

۱. در ریشهٔ پروژه، وابستگی‌ها را در محیط توسعه نصب کنید:

```powershell
npm install
```

۲. ابتدا Schema هدف را اعتبارسنجی کنید:

```powershell
npm run db:validate:pg
```

۳. متغیرها را فقط برای دیتابیس خالی staging تنظیم کنید (مقادیر نمونه را با مشخصات دیتابیس دورریختنی خود جایگزین کنید):

```powershell
$env:ACMS_ALLOW_CREATE_PG_BASELINE = '1'
$env:ACMS_PG_BASELINE_TARGET = 'disposable'
$env:DATABASE_URL = 'postgresql://USER:PASSWORD@localhost:5432/acms_stage51_disposable?schema=public&sslmode=disable'
```

۴. تولید baseline فقط از Schema PostgreSQL و با Prisma CLI محلی:

```powershell
npm run db:baseline:pg
```

این فرمان SQL را تولید می‌کند و به دیتابیس متصل نمی‌شود. فایل `prisma/migrations/<timestamp>_init/migration.sql` باید توسط مهندس بازبینی شود. اگر پوشهٔ migrations از قبل ایجاد شده باشد، ابزار از بازنویسی آن خودداری می‌کند.

۵. فقط پس از بازبینی SQL و اطمینان از خالی و دورریختنی بودن دیتابیس، وضعیت و preflight را بررسی کنید:

```powershell
npm run db:preflight:pg
npm run db:status:pg
```

۶. سپس روی همان دیتابیس خالی staging مهاجرت را اجرا کنید:

```powershell
npm run db:migrate:pg
```

۷. پس از اجرا، وضعیت، ساختار و یتیم‌بودن روابط را بررسی کنید:

```powershell
npm run db:status:pg
npm run db:check:structure:pg
npm run db:check:orphans:pg
```

۸. بعد از تأیید محیط staging، کلیدهای تأیید baseline را از نشست PowerShell پاک کنید:

```powershell
Remove-Item Env:ACMS_ALLOW_CREATE_PG_BASELINE -ErrorAction SilentlyContinue
Remove-Item Env:ACMS_PG_BASELINE_TARGET -ErrorAction SilentlyContinue
```

## هشدار مهم برای دیتابیس موجود

Baseline تولیدشده از `--from-empty` برای ساخت ساختار از صفر است. آن را کورکورانه روی دیتابیس دارای جدول اجرا نکنید. دیتابیس موجود نیازمند تطبیق schema، بررسی داده‌ها و تصمیم‌گیری کنترل‌شده دربارهٔ `prisma migrate resolve --applied` است. انتقال SQLite به PostgreSQL نیز فرایندی جداگانه با snapshot ثابت، شمارش رکوردها و تطبیق روابط است؛ اجرای baseline به‌تنهایی انتقال داده محسوب نمی‌شود.

## تغییرات این بسته

- فقط این گزارش مرحلهٔ ۵۱ به مستندات اضافه شده است.
- کد محصول، Schemaها، APIها و داده‌های برنامه تغییر نکرده‌اند.
- هیچ migration ساختگی اضافه نشده است.

## گام بعد

برای بستن Stage 51 باید فرمان‌های بالا در محیط Windows توسعه با Prisma CLI و PostgreSQL staging اجرا شوند، SQL تولیدی بازبینی شود و گزارش واقعی `migrate status`، ساختار جداول و تطبیق داده‌ها ثبت گردد. پس از آن می‌توان با اطمینان به Stage 52 رفت.
