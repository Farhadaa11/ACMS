# گزارش تحویل ACMS — Stage 23.14

**عنوان:** گاردهای اجرای انتقال SQLite به PostgreSQL  
**مبنای کار:** آرشیو Stage 23.13  
**محدوده:** فقط نسخه توسعه‌ای استخراج‌شده؛ بدون اتصال یا تغییر Production.

## تغییرات

1. اعتبارسنجی ساختاری URL مقصد PostgreSQL؛ وجود host و نام دیتابیس الزامی است.
2. رد دیتابیس‌های سیستمی PostgreSQL شامل `postgres`، `template0` و `template1`.
3. رد SQLite in-memory و URL بدون مسیر فایل پایدار.
4. الزام `ACMS_SQLITE_SOURCE_FROZEN=1` برای تأیید توقف نوشتن روی منبع.
5. الزام `ACMS_PG_MIGRATION_CONFIRM_TARGET=host:port/database` با تطبیق دقیق مقصد.
6. اعتبارسنجی مدل‌ها و شمارش‌های preflight؛ مدل تکراری، شمارش ناقص، منفی یا غیرعددی رد می‌شود.
7. مقایسهٔ شمارش رکوردهای منبع قبل و بعد از انتقال برای کشف تغییر تعداد ردیف‌ها حین عملیات.
8. به‌روزرسانی Runbook و راهنمای فارسی.

## نتایج اجرای واقعی

| بررسی | نتیجه |
|---|---|
| `npm run test:infra` | ۵۴ تست موفق، صفر ناموفق |
| `npm run readiness` | ۲۷ PASS، صفر Error، سه Warning |
| `node --check scripts/migration-safety-core.mjs` | موفق |
| `node --experimental-strip-types --check scripts/migrate-sqlite-to-postgres.ts` | موفق |
| `npm test` | Exit 127؛ `tsx` نصب نیست |
| Prisma CLI / `npm ci` | اجرا نشد؛ `node_modules` و Lockfile وجود ندارد |
| PostgreSQL staging | در محیط در دسترس نبود؛ ابزارهای `postgres`, `initdb`, `pg_ctl`, `psql`, `docker`, `podman` یافت نشدند |
| Migration واقعی / Backup / Restore | اجرا نشد |

## هشدارهای باقیمانده

- کنترل snapshot فقط تغییر تعداد ردیف‌ها را تشخیص می‌دهد؛ تغییر محتوا با شمارش ثابت را تشخیص نمی‌دهد. توقف نوشتن منبع همچنان شرط لازم است.
- مقصد باید staging مستقل و disposable باشد. اگر انتقال ناقص شد، اجرای دوباره روی همان مقصد مجاز نیست؛ پس از بررسی اپراتور مقصد آزمایشی را از نو بسازید.
- تست‌های زیرساخت، جایگزین تست کامل برنامه، PostgreSQL واقعی، تطبیق داده، یا آزمون بازیابی پشتیبان نیستند.
- `package-lock.json` هنوز موجود نیست؛ نصب تکرارپذیر و `npm ci` تأیید نشده است.

## وضعیت تصمیم

**Stage 23.14: اصلاحات و تست‌های مستقل زیرساخت موفق؛ مهاجرت واقعی هنوز قابل تأیید نیست.**  
هیچ Production URL، credential یا اتصال دیتابیس عملیاتی استفاده نشد و هیچ Migration یا نوشتنی روی دیتابیس انجام نشد.
