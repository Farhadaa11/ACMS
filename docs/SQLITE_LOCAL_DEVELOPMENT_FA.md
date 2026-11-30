# راهنمای اجرای موقت ACMS با SQLite

## هدف و محدودیت

این مسیر برای توسعه‌دهنده‌ای است که فعلاً PostgreSQL یا Docker در اختیار ندارد. پروژه از `prisma/schema.prisma` با provider برابر `sqlite` استفاده می‌کند. مسیر PostgreSQL مستقل باقی می‌ماند و این راهنما هیچ تغییری در آن ایجاد نمی‌کند. SQLite محلی را برای اطلاعات واقعی و حساس متقاضیان یا بهره‌برداری سفارت استفاده نکنید.

## پیش‌نیاز

- Node.js حداقل 20.9
- npm
- دسترسی شبکه برای نصب وابستگی‌ها (در بسته `package-lock.json` موجود نیست)

## فرمان‌های PowerShell

از پوشه اصلی پروژه اجرا کنید:

```powershell
Copy-Item .env.sqlite.example .env
npm install
npm run setup:sqlite
npm run dev
```

مرورگر: `http://localhost:3000`

`setup:sqlite` این کارها را به‌ترتیب انجام می‌دهد:

1. تولید Prisma Client با `--provider=sqlite`؛
2. اجرای `prisma db push` فقط با `DATABASE_URL` از نوع `file:` و روی schema SQLite؛
3. اجرای seed دمو.

فایل دیتابیس از `DATABASE_URL=file:./dev.db` در مسیر `prisma/dev.db` ساخته می‌شود. از فایل آن پشتیبان بگیرید و آن را به Git اضافه نکنید.

## حساب‌های دمو

در محیط محلی با `DEMO_MODE=true`، seed حساب‌های `admin`، `officer`، `finance` و `citizen` را با رمز آزمایشی `Demo@12345` ایجاد می‌کند. این حساب‌ها صرفاً برای آزمایش‌اند؛ برای هر محیط غیرمحلی باید حذف/غیرفعال و اسرار واقعی و مستقل تنظیم شوند.

## خطاهای رایج

- **Database provider is not configured:** فایل `.env` را از `.env.sqlite.example` بسازید و بررسی کنید `ACMS_DB_PROVIDER=sqlite` و `DATABASE_URL=file:./dev.db` باشند.
- **Prisma CLI is not installed:** `npm install` را در ریشه پروژه اجرا کنید.
- **Demo seed is disabled:** در فایل محلی `.env` مقدار `DEMO_MODE=true` را فقط برای دیتابیس آزمایشی قرار دهید.
- **db:push فقط SQLite است:** این فرمان برای PostgreSQL یا Production نیست؛ برای PostgreSQL از Migrationهای نسخه‌بندی‌شده و بازبینی‌شده استفاده کنید.
- **Prisma Client با provider دیگر ساخته شده:** `npm run setup:sqlite` را دوباره اجرا کنید تا Client متناسب با SQLite تولید و schema محلی sync شود.

## تغییرات Schema

پس از تغییر مدل‌ها در `prisma/schema.prisma`، در محیط محلی `npm run setup:sqlite` را دوباره اجرا کنید. `db push` ممکن است ساختار دیتابیس محلی را تغییر دهد؛ پیش از آن از `prisma/dev.db` نسخه پشتیبان بگیرید. این روش جایگزین Migration نسخه‌بندی‌شده PostgreSQL نیست.

## بازگشت به PostgreSQL

1. اجرای برنامه را متوقف کنید.
2. `.env` را با تنظیمات PostgreSQL جایگزین کنید.
3. `ACMS_DB_PROVIDER=postgresql` و `DATABASE_URL=postgresql://...` را تنظیم کنید.
4. `npm run db:generate:pg` را اجرا کنید.
5. فقط Migrationهای PostgreSQL بازبینی‌شده را در دیتابیس مقصد اعمال کنید.

SQLite و PostgreSQL دو دیتابیس جدا هستند؛ تغییر provider داده‌ها را منتقل نمی‌کند. برای انتقال داده باید فرایند مهاجرت جداگانه، backup و تطبیق رکوردها اجرا شود.


## پیش‌نیاز PDF فرم رسمی

برای ساخت PDF واقعی در مسیر فرم رسمی، روی همان ویندوزی که Next.js اجرا می‌شود Chrome یا Edge نصب باشد. اگر مسیر خودکار پیدا نشد، `ACMS_CHROMIUM_PATH` را در `.env` روی فایل اجرایی مرورگر تنظیم کنید؛ برای نمونه:

`ACMS_CHROMIUM_PATH="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"`

بدون مرورگر، پیش‌نمایش HTML همچنان قابل مشاهده است، اما عملیات «تولید و ذخیرهٔ PDF» با پیام روشن در دسترس نبودن مرورگر متوقف می‌شود و پرونده به‌اشتباه تکمیل‌شده علامت نمی‌خورد.
