# گزارش Stage 52 — آماده‌سازی تحویل برای تست عملی SQLite

## کارهای تکمیل‌شده

1. مسیر SQLite در Stage 51 بررسی شد: انتخاب provider، تولید Prisma Client، `db push` محدود به `file:` و seed دمو.
2. Seed اطلاعیه‌های نمونه اصلاح شد تا اجرای مجدد آن اطلاعیه‌های هم‌عنوان را تکثیر نکند. اطلاعیه‌های موجود بازنویسی نمی‌شوند.
3. تست idempotency به `tests/sqlite-local-setup.test.mjs` اضافه شد.
4. تست‌های مستقل `.mjs` پروژه اجرا شدند: **۱۵۷ passed / ۰ failed / ۰ skipped**.
5. برابری ساختاری schemaهای SQLite و PostgreSQL (به‌جز provider) در تست موجود تأیید شد.

## محدودیت تأیید

در محیط ساخت `node_modules` موجود نیست و نصب وابستگی‌ها/دسترسی شبکه ممکن نبود. بنابراین موارد زیر هنوز تأیید عملی نشده‌اند:

- `npm install`
- `npm run setup:sqlite` و اجرای واقعی `prisma generate` و `prisma db push`
- اجرای واقعی `prisma/seed.ts` روی SQLite
- `npm run dev`، ورود و پیمایش رابط کاربری
- Build کامل و تست مرورگر

## دستور اجرای تست روی Windows PowerShell

از پوشه ریشه پروژه:

```powershell
Copy-Item .env.sqlite.example .env
npm install
npm run setup:sqlite
npm run dev
```

سپس `http://localhost:3000` را باز کنید. حساب‌های دمو: `admin`، `officer`، `finance`، `citizen`؛ رمز: `Demo@12345`.

برای تست خودکار پس از نصب وابستگی‌ها:

```powershell
npm test
npm run test:infra
```

## هشدارها

- SQLite فقط برای توسعه و تست موقت است، نه Production یا داده واقعی هویتی/کنسولی.
- فایل دیتابیس: `prisma/dev.db`. قبل از تغییر schema از آن نسخه پشتیبان بگیرید.
- اطلاعات بانکی در فایل نمونه صرفاً آزمایشی‌اند و نباید برای پرداخت واقعی استفاده شوند.
- اجرای دوباره `setup:sqlite` schema را sync می‌کند؛ seed اطلاعیه‌ها اکنون در برابر تکرار مقاوم است.
- انتقال SQLite به PostgreSQL خودکار نیست و نیازمند فرایند مهاجرت و تطبیق داده‌هاست.
