# ACMS Stage 23.19 — ارتقای امنیتی وابستگی‌ها و سازگاری Next.js 15

مبنا: فایل Stage 23.18 ارائه‌شده در گفتگو. این مرحله در Working Copy مستقل ساخته شد؛ Stage 23.18 و نسخه‌های قبلی دست‌نخورده‌اند.

## وضعیت: PARTIAL — نیازمند نصب و اعتبارسنجی در محیط دارای شبکه

کد و تنظیمات وابستگی برای خروج از Next.js 14.2.18 آسیب‌پذیر آماده شده است. در محیط اجرای این مرحله دسترسی به npm registry برقرار نبود و `node_modules` نیز وجود نداشت؛ بنابراین lockfile جدید، نصب واقعی، `npm audit` پس از اصلاح، TypeScript کامل و Build نهایی قابل تأیید نبودند. هیچ lockfile حدسی یا دستی ساخته نشده است.

## تغییرات واقعی

1. `next` از `14.2.18` به `15.5.29` ارتقا داده شد؛ این نسخه از شاخهٔ 15، React 18 را حفظ می‌کند و اصلاحات امنیتی منتشرشده تا بستهٔ امنیتی ۳ نوامبر ۲۰۲۶ را در بر می‌گیرد.
2. `sharp` به `0.35.5` و `zod` به `4.6.7` ارتقا داده شدند.
3. `postcss` به `8.5.23` ارتقا یافت و override سراسری هم اضافه شد تا نسخهٔ تو‌در‌توی PostCSS نیز از محدودهٔ آسیب‌پذیر خارج شود.
4. دو schema مبتنی بر `z.record` با امضای دوپارامتری Zod 4 سازگار شدند.
5. APIهای درخواست Next.js 15 به‌صورت async اصلاح شدند: `cookies()`، `headers()`، `params` در route handlers و صفحات پویا، و `searchParams`.
6. مصرف‌کنندگان `getLang()` و `getT()` نیز برای async شدن کوکی‌ها به‌روزرسانی شدند.
7. فلگ قدیمی `experimental.instrumentationHook` از `next.config.mjs` حذف شد؛ `instrumentation.ts` در Next.js 15 پایدار است.
8. حداقل Node در `engines` به `>=20.9.0` افزایش یافت؛ Node کاربر (`20.16.0`) این شرط را برآورده می‌کند.
9. تست ایستای جدید `tests/next15-security-upgrade.test.mjs` اضافه شد و به `test:infra` پیوند خورد.

## آزمون‌های واقعاً اجراشده

- `npm run test:infra`: **۱۰۶ PASS، صفر FAIL**؛ شامل ۴ تست ایستای جدید سازگاری ارتقا.
- `npm run readiness`: **۷۹ PASS، صفر Error، سه Warning**.
- بررسی نحوی فایل‌های TS/TSX تغییرکرده با TypeScript سراسری: **بدون خطای Syntax**؛ خطاهای unresolved module به‌دلیل نبود وابستگی‌ها باقی است و این بررسی جایگزین typecheck نیست.
- `node --test tests/next15-security-upgrade.test.mjs`: **۴ PASS، صفر FAIL** (همچنین در مجموعهٔ infra اجرا شد).

## مواردی که اجرا نشدند / مسدودکننده‌ها

- `npm test`: اجرا نشد؛ خطای واقعی `tsx: not found` به‌علت نبود `node_modules`.
- `npm run build`: در prebuild متوقف شد؛ `@vladmandic/face-api` نصب نبود.
- `npm ci` و `npm audit` برای نسخه‌های جدید: اجرا نشدند؛ محیط sandbox به registry دسترسی نداشت.
- TypeScript کامل، تست‌های واقعی تصویر با Sharp، PostgreSQL، Migration، ClamAV/EICAR، انتقال SQLite و Backup/Restore واقعی همچنان تأیید نشده‌اند.
- `package-lock.json` در آرشیو مبنا موجود نبود؛ در این مرحله نیز lockfile ساخته نشده است.

## گام لازم در محیط ویندوز کاربر

پس از استخراج این نسخه در پوشه‌ای مستقل، در PowerShell و در همان پوشه پروژه، فرمان‌ها را جداگانه اجرا کنید:

```powershell
npm install
npm ls next react react-dom sharp zod postcss
npm audit
npm test
npm run build
```

`npm install` باید lockfile جدید را بر اساس نسخه‌های اصلاح‌شده تولید کند. پس از دریافت خروجی‌ها و lockfile، باید `npm ci` در یک کپی تمیز اجرا و lockfile از نظر تطابق و integrity بررسی شود. تا آن زمان، این مرحله «امنیت اصلاح‌شده و آمادهٔ Production» محسوب نمی‌شود.

## محدودیت محیط و ایمنی

هیچ دیتابیس، Migration، Backup واقعی، ClamAV واقعی یا Production در این مرحله لمس نشده است. هیچ Secret یا Connection String در آرشیو ثبت نشده است. Production همچنان ممنوع است تا تمام گیت‌های امنیتی و زیرساختی بسته شوند.
