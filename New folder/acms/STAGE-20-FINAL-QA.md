# ACMS Stage 20 — Final QA & Production Readiness

این مرحله «ممیزی نهایی» است، نه ادعای صددرصد Production-Ready بودن.

## اضافه‌شده
- اسکریپت `scripts/final-readiness.mjs` برای کنترل خودکار فایل‌های حیاتی، اسکریپت‌های Production، متغیرهای محیطی، موجودی APIها، مسیرهای cron و برخی نشانه‌های احراز هویت.
- دستور `npm run readiness`.
- گزارش `FINAL-PRODUCTION-READINESS.md` که خروجی ممیزی اولیه را ثبت می‌کند.
- چک‌لیست Release Gate برای جلوگیری از استقرار شتاب‌زده.

## تست‌های موجود
تمام تست‌های مرحله‌های قبلی در `npm test` نگه داشته شده‌اند؛ تست‌های Stage 14 تا 19 نیز در script تست پروژه باقی مانده‌اند.

## محدودیت مهم
در محیط ساخت فعلی، وابستگی‌های `node_modules` نصب نیست؛ بنابراین اجرای کامل `npm test` و `npm run build` با موفقیت واقعی ادعا نمی‌شود. این بسته باید در یک محیط تمیز با `npm ci` بررسی شود.

## Release Gate
1. `npm ci`
2. `npm run readiness`
3. `npm test`
4. تنظیم Secrets واقعی و `DEMO_MODE=false`
5. اعتبارسنجی PostgreSQL و migration
6. `npm run build`
7. آزمون backup/restore و مانیتورینگ
8. تست نفوذ مستقل پیش از دریافت اطلاعات واقعی شهروندان
