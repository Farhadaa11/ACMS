# Stage 23.7 — زیرساخت baseline و کنترل همسانی PostgreSQL

وضعیت: ابزارها و آزمون‌های ایستای این مرحله در کپی توسعه‌ای اضافه شده‌اند. هیچ migration واقعی تولید یا روی دیتابیسی اجرا نشده است.

## تغییرات

1. `scripts/prisma-schema-parity.mjs` محتوای کامل دو schema را پس از حذف توضیحات و نرمال‌سازی تفاوت provider مقایسه می‌کند. بنابراین اختلاف فیلد، رابطه، enum یا index نیز تشخیص داده می‌شود؛ نه فقط اختلاف نام مدل‌ها.
2. `scripts/create-pg-baseline.mjs` برای تولید baseline اولیه از خود Prisma CLI محلی استفاده می‌کند:
   - نیازمند `ACMS_ALLOW_CREATE_PG_BASELINE=1` است.
   - نیازمند `ACMS_PG_BASELINE_TARGET=disposable` است.
   - `DATABASE_URL` باید PostgreSQL باشد.
   - اگر `prisma/migrations` از قبل وجود داشته باشد، هیچ چیزی را بازنویسی نمی‌کند.
   - اگر Prisma CLI محلی نصب نباشد، متوقف می‌شود و چیزی دانلود نمی‌کند.
   - SQL خالی یا فاقد `CREATE TABLE` را ذخیره نمی‌کند.
   - فایل‌ها ابتدا در پوشه موقت ساخته و سپس به‌صورت یک‌جا به `prisma/migrations` منتقل می‌شوند.
3. فرمان‌های جدید:
   - `npm run db:baseline:pg`
   - `npm run test:infra`
4. `scripts/final-readiness.mjs` اکنون همسانی کامل datamodel را بررسی می‌کند.

## ساخت baseline روی محیط آزمایشی

ابتدا وابستگی‌ها را با lockfile بازبینی‌شده نصب کنید و سپس روی workspace جداگانه اجرا کنید:

```bash
ACMS_ALLOW_CREATE_PG_BASELINE=1 \\
ACMS_PG_BASELINE_TARGET=disposable \\
DATABASE_URL='postgresql://USER:PASSWORD@HOST:5432/acms_staging' \\
npm run db:baseline:pg
```

این فرمان از `prisma migrate diff --from-empty --to-schema-datamodel ... --script` استفاده می‌کند و به `DATABASE_URL` متصل نمی‌شود؛ URL و تأیید disposable بودن، گاردهای صریح اپراتور هستند. SQL تولیدشده باید قبل از هر استفاده انسانی بازبینی شود. سپس فقط روی دیتابیس PostgreSQL خالی و دورریختنی staging، `npm run db:migrate:pg` اجرا شود.

## هشدار برای دیتابیس موجود

Baseline تولیدشده برای ساخت schema از صفر است. آن را کورکورانه روی دیتابیس دارای جدول اجرا نکنید. دیتابیس موجود به بررسی تطبیق schema و فرایند جداگانهٔ `prisma migrate resolve --applied` نیاز دارد؛ این مرحله آن را خودکار انجام نمی‌دهد.

## آزمون‌ها و محدودیت‌ها

- `npm run test:infra` از Node.js test runner استفاده می‌کند و برای آزمون گاردها به `tsx` نیاز ندارد.
- `npm test`، `prisma validate/generate`، تولید واقعی baseline، `next build` و تست اتصال/مهاجرت PostgreSQL فقط با نصب وابستگی‌ها و یک PostgreSQL آزمایشی قابل تأیید هستند.
- هیچ migration SQL ساختگی یا دستی به مخزن اضافه نشده است.
- نبود `package-lock.json` همچنان مانع نصب تکرارپذیر با `npm ci` است.
