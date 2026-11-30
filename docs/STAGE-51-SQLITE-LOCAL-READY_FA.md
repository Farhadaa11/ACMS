# گزارش Stage 51 — آماده‌سازی اجرای موقت SQLite

## هدف

فراهم‌کردن مسیر اجرای محلی ACMS بدون PostgreSQL و Docker، بدون حذف یا جایگزینی مسیر PostgreSQL موجود.

## تکمیل‌های بازبینی بعدی

- Seed اطلاعیه‌های نمونه idempotent شد: اجرای مجدد seed، اطلاعیه‌های هم‌عنوان را تکثیر نمی‌کند و محتوای موجود را بازنویسی نمی‌کند.
- تست جدید این رفتار را کنترل می‌کند.
- تنظیمات نمونه پرداخت دستی مطابق قرارداد تست موجود پروژه حفظ شد؛ شماره کارت و شبا فقط داده نمونه هستند و برای دریافت واقعی وجه نیستند.

## تغییرات انجام‌شده

### فایل‌های اصلاح‌شده
- `.env.sqlite.example`: افزودن `DEMO_MODE=true` برای اینکه seed محلی مجاز باشد؛ این مقدار فقط برای محیط توسعه/دمو است.
- `README.md`: افزودن راهنمای سریع PowerShell برای SQLite و توضیح مسیر دیتابیس، حساب‌های دمو و بازگشت به PostgreSQL.
- `package.json`: افزودن تست راه‌اندازی SQLite به مجموعهٔ تست اصلی و تست‌های زیرساخت.

### فایل‌های ایجادشده
- `docs/SQLITE_LOCAL_DEVELOPMENT_FA.md`: راهنمای کامل راه‌اندازی و رفع خطاهای رایج.
- `tests/sqlite-local-setup.test.mjs`: تست گاردهای راه‌اندازی SQLite.

## روش اجرا در Windows PowerShell

از پوشهٔ اصلی پروژه:

```powershell
Copy-Item .env.sqlite.example .env
npm install
npm run setup:sqlite
npm run dev
```

سپس `http://localhost:3000` را باز کنید.

- Prisma Client با schema SQLite تولید می‌شود.
- `prisma db push` فقط با URL از نوع `file:` و فقط در محیط غیر Production اجرا می‌شود.
- seed دمو اجرا می‌شود.
- مسیر `file:./dev.db` نسبت به schema Prisma است؛ بنابراین فایل در `prisma/dev.db` قرار می‌گیرد.

حساب‌های دمو: `admin`، `officer`، `finance`، `citizen`؛ رمز آزمایشی `Demo@12345`.

## آزمون‌های اجراشده در محیط ساخت

فرمان:

```bash
node --test tests/db-provider.test.mjs tests/db-production-guard.test.mjs tests/production-env.test.mjs tests/migration-safety.test.mjs tests/pg-infra.test.mjs tests/db-schema-core.test.mjs tests/sqlite-local-setup.test.mjs
```

نتیجهٔ بازبینی قبلی: **۶۲ موفق، ۰ ناموفق، ۰ Skip**.

پس از اصلاح idempotency مربوط به seed، کل تست‌های مستقل Node با فرمان `node --test tests/*.test.mjs` اجرا شد: **۱۵۷ موفق، ۰ ناموفق، ۰ Skip**.

این آزمون‌ها تست‌های Node مستقل و گاردهای پیکربندی/مهاجرت هستند؛ اجرای واقعی Prisma Client یا ساخت فایل SQLite محسوب نمی‌شوند.

## موارد NOT VERIFIED

- `npm install` و دریافت وابستگی‌ها در محیط ساخت انجام نشد.
- `prisma generate`، `prisma db push` و seed واقعی اجرا نشدند؛ `node_modules` در محیط ساخت موجود نیست و شبکه برای نصب وابستگی‌ها در دسترس نبود.
- اجرای Next.js و ورود به رابط کاربری روی مرورگر تأیید نشده است.
- Build کامل و سناریوی یکپارچهٔ ۲۷ مرحله‌ای تأیید نشده‌اند.

## مرزهای ایمنی

- SQLite برای توسعه و آزمایش موقت است، نه Production و نه نگهداری اطلاعات واقعی متقاضیان.
- `setup:sqlite` مسیر PostgreSQL را تغییر نمی‌دهد.
- SQLite و PostgreSQL دو دیتابیس جدا هستند؛ تغییر provider داده‌ها را منتقل نمی‌کند.
- برای PostgreSQL همچنان باید Migrationهای نسخه‌بندی‌شده و بازبینی‌شده اعمال شوند.
- پیش از اجرای مجدد `setup:sqlite` پس از تغییر Schema، از `prisma/dev.db` نسخهٔ پشتیبان تهیه کنید؛ `db push` می‌تواند ساختار دیتابیس محلی را تغییر دهد.

## وضعیت مرحله

<badge>مسیر راه‌اندازی و تست ایستا آماده است</badge>

اجرای عملی Prisma و Next.js روی Windows کاربر هنوز انجام نشده است. برای تأیید نهایی باید وابستگی‌ها نصب، دیتابیس SQLite ساخته، seed اجرا و رابط کاربری در مرورگر باز شود.
