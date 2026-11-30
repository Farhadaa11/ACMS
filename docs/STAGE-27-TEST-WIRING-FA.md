# گزارش مرحله ۲۷ — تکمیل پوشش فرمان اصلی تست

## A. بررسی اولیه
- فایل‌های بررسی‌شده: `package.json`، `docs/STAGE-26-DISCOVERY-STATUS.md` و ۹ فایل تست زیرساختی که در فرمان `npm test` ثبت نشده بودند.
- نقص: ۹ تست موجود در اجرای استاندارد `npm test` فراخوانی نمی‌شدند؛ در نتیجه CI یا توسعه‌دهنده‌ای که فقط فرمان اصلی را اجرا می‌کرد، بخشی از کنترل‌های زیرساختی را اجرا نمی‌کرد.

## B. تغییرات
- `package.json`: هر ۹ فایل تست زیر به اسکریپت اصلی `test` افزوده شد:
  - `tests/backup-stream.test.mjs`
  - `tests/calendar-integrity-sql.test.mjs`
  - `tests/db-schema-core.test.mjs`
  - `tests/lint-config.test.mjs`
  - `tests/lockfile-bootstrap.test.mjs`
  - `tests/migration-safety.test.mjs`
  - `tests/next15-security-upgrade.test.mjs`
  - `tests/portable-postgres.test.mjs`
  - `tests/run-bin.test.mjs`
- هیچ قابلیت برنامه، مدل دیتابیس یا API حذف یا بازنویسی نشد.

## C. امنیت
- پوشش اجرای خودکار تست‌های مربوط به backup/restore، migration safety، ساختار دیتابیس، قفل وابستگی و سازگاری نسخه Next.js افزایش یافت.
- این تغییر به‌تنهایی اثبات‌کننده امنیت عملیاتی یا صحت رفتار HTTP/DB نیست.

## D. دیتابیس
- هیچ Schema یا Migration تغییر نکرد.
- داده‌های دیتابیس دست‌نخورده باقی ماندند؛ هیچ اتصال یا تغییری روی دیتابیس انجام نشد.

## E. تست
- اجرای مستقل ۹ فایل جدید با `node --test`: **۷۳ تست موفق، ۰ ناموفق، ۰ ردشده**.
- محیط فاقد `node_modules` و وابستگی‌های محلی پروژه بود؛ بنابراین `npm test` کامل، TypeScript، ESLint، Prisma generate/validate و Next build اجرا نشدند.
- PostgreSQL، مرورگر و سرویس‌های خارجی در این مرحله آزمایش نشدند.

## F. باقی‌مانده
1. نصب قطعی وابستگی‌ها و تولید/بازبینی `package-lock.json`.
2. اجرای کامل `npm test`، `tsc`، `lint` و build.
3. تست‌های واقعی PostgreSQL برای concurrency و محدودیت‌های دیتابیس.
4. ادامه ممیزی خط‌به‌خط routeها و کنترل IDOR/BOLA با دو حساب واقعی.

**وضعیت:** مرحله ۲۷ در محدوده ثبت تست‌های زیرساختی تکمیل شد؛ پروژه Production Ready اعلام نمی‌شود.
