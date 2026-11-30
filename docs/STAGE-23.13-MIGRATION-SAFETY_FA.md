# Stage 23.13 — ایمن‌سازی انتقال داده SQLite به PostgreSQL

## تغییرات

- پیش از شروع انتقال، schema مبدأ SQLite و schema مقصد PostgreSQL با حذف تفاوت provider مقایسه می‌شوند؛ هر اختلافی عملیات را متوقف می‌کند.
- مدل‌هایی که فیلد یکتای `@id` ندارند برای انتقال cursor-based رد می‌شوند.
- در حالت اجرا، ابتدا شمارش تمام جدول‌های مبدأ و مقصد انجام می‌شود؛ هیچ نوشتنی پیش از تکمیل این preflight آغاز نمی‌شود.
- اگر حتی یک جدول مقصد ردیف داشته باشد، اجرای انتقال متوقف می‌شود.
- گزینهٔ `--allow-nonempty` رد شده است؛ این گزینه می‌توانست باعث تلاش برای درج تکراری شود.
- اجرای واقعی به دو تأیید صریح نیاز دارد: `ACMS_ALLOW_SQLITE_TO_PG_MIGRATION=1` و `ACMS_PG_MIGRATION_TARGET=disposable`.
- اجرای واقعی با `NODE_ENV=production` ممنوع است.
- آزمون‌های خالص برای URLها، تأییدهای اجرا، شناسهٔ پایدار، خالی‌بودن مقصد و تطبیق شمارش اضافه شده‌اند.

## فرمان‌ها

Dry-run (بدون نوشتن):

```bash
SQLITE_SOURCE_URL=file:./dev.db DATABASE_URL=postgresql://... npx tsx scripts/migrate-sqlite-to-postgres.ts
```

اجرای واقعی فقط روی PostgreSQL staging دورریختنی و خالی، پس از پشتیبان معتبر و بازبینی dry-run:

```bash
ACMS_ALLOW_SQLITE_TO_PG_MIGRATION=1 \
ACMS_PG_MIGRATION_TARGET=disposable \
SQLITE_SOURCE_URL=file:./dev.db \
DATABASE_URL=postgresql://... \
npx tsx scripts/migrate-sqlite-to-postgres.ts --execute
```

## محدودیت‌ها و وضعیت تأیید

- در این مرحله هیچ اتصال SQLite یا PostgreSQL انجام نشده است.
- هیچ Migration یا انتقال داده اجرا نشده است.
- تست‌ها فقط منطق خالص گاردها را پوشش می‌دهند؛ رفتار Prisma روی PostgreSQL واقعی هنوز تأیید نشده است.
- عملیات کپی بین مدل‌ها تراکنش سراسری واحد ندارد. اگر اجرا نیمه‌کاره متوقف شود، مقصد نیمه‌پر نباید دوباره استفاده شود؛ پس از بررسی، staging دورریختنی باید از نو ساخته شود.
- `npm test` و Build به‌دلیل نبود `tsx` و وابستگی‌های نصب‌شده در این محیط قابل اجرا نیستند.
