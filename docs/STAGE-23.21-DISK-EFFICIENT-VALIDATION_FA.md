# ACMS Stage 23.21 — اجرای کم‌مصرف اعتبارسنجی وابستگی‌ها

## هدف
این مرحله فقط اجراکننده اعتبارسنجی Stage 23.20 را بهینه می‌کند تا نصب وابستگی‌ها دوبار انجام نشود. کد اجرایی برنامه و نسخه‌های وابستگی تغییر نکرده‌اند.

## تغییر واقعی
- اجراکننده قبلی ابتدا `npm install` کامل و سپس `npm ci` را اجرا می‌کرد؛ این کار نصب را دوبار انجام می‌داد.
- اجراکننده جدید ابتدا `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` را اجرا می‌کند تا فقط lockfile ساخته شود و `node_modules` نصب نشود.
- سپس فقط یک بار `npm ci` اجرا می‌شود؛ اسکریپت `postinstall` در همین مرحله Face API assets را آماده می‌کند.
- خروجی‌ها در `validation-results-stage23.21/` ذخیره می‌شوند.

## اجرا در Windows PowerShell
از ریشه پروژه:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\validate-stage23.21.ps1
```

نیازمندی Node.js: `>=20.9.0`. نسخه `20.16.0` با این شرط سازگار است.

## اعتبارسنجی در محیط سازنده
- `npm run test:infra`: 106 PASS، صفر FAIL.
- `npm run readiness`: 79 PASS، صفر Error، سه Warning (نبود lockfile، نبود migration history و نبود node_modules).
- چهار نسخه دقیق Next 15.5.29، Sharp 0.35.5، Zod 4.6.7 و PostCSS 8.5.23 با بررسی مستقل OSV/NPM تطبیق داده شدند: صفر آسیب‌پذیری شناخته‌شده برای همین چهار نسخه.
- بررسی کل package manifest (20 وابستگی مستقیم و توسعه‌ای، با rangeهای فعلی) صفر آسیب‌پذیری گزارش کرد؛ این بررسی جایگزین اسکن lockfile واقعی و `npm audit` نیست.
- دسترسی این محیط به `registry.npmjs.org` با خطای DNS `EAI_AGAIN` برقرار نشد؛ بنابراین lockfile واقعی، نصب کامل، `npm audit`، `npm test` و Build نهایی در این محیط اجرا نشدند.

## گیت‌های باز
- ساخت و بازبینی `package-lock.json` واقعی در Windows.
- موفقیت `npm ci`، `npm audit` با صفر آسیب‌پذیری، `npm test` و `npm run build`.
- سپس آزمون‌های واقعی PostgreSQL، migration baseline، انتقال SQLite، Backup/Restore، ClamAV/EICAR و SSRF شبکه‌ای در staging.

## ایمنی
هیچ دیتابیس، migration، backup واقعی، deployment یا محیط Production لمس نشده است. تا بسته‌شدن گیت‌ها، Production ممنوع است.
