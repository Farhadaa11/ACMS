# راهنمای نگهداری Migrationهای PostgreSQL

در نسخه Stage 23.14 پوشهٔ Migration وجود نداشت. برای جلوگیری از جعل یا حدس SQL، baseline اولیه باید با Prisma CLI پین‌شدهٔ 5.22.0 از `prisma/schema.postgres.prisma` تولید و سپس بازبینی شود.

## ایجاد baseline اولیه

```bash
ACMS_ALLOW_CREATE_PG_BASELINE=1 \
ACMS_PG_BASELINE_TARGET=disposable \
npm run db:baseline:pg
```

این فرمان فقط فایل SQL را تولید می‌کند و به دیتابیس وصل نمی‌شود. بعد از بازبینی، `prisma/migrations/migration_lock.toml` و پوشهٔ زمان‌دار حاوی `migration.sql` را در Git commit کنید. از این پس این baseline را بازتولید نکنید.

## ایجاد Migration بعدی

فقط در محیط Development و با دیتابیس توسعه:

```bash
ACMS_ALLOW_CREATE_PG_MIGRATION=1 \
npm run db:migration:create -- --name add_service_field
```

فایل SQL جدید را بازبینی کنید. هر Migration یک‌بار ایجاد و commit می‌شود؛ فایل‌های قبلی هرگز ویرایش/حذف/بازنویسی نمی‌شوند.

## استقرار

در Staging/Production:

```bash
npm run db:preflight:pg
npm run db:status:pg
npm run db:migrate:pg
```

`migrate deploy` فقط migrationهای اجرا‌نشده را اعمال می‌کند. Preflight دیتابیس موجود بدون تاریخچه را رد می‌کند. برای دیتابیس دارای جدول‌های قبلی، ابتدا schema را مستقل تطبیق دهید و فقط پس از اثبات تطابق کامل، migration اولیه را با `prisma migrate resolve --applied <migration-name>` ثبت کنید؛ این فرمان SQL جدول‌ساز را اجرا نمی‌کند.

هر Migration حاوی DROP/TRUNCATE/DELETE/UPDATE یا تغییر نوع ستون، بالقوه مخرب تلقی می‌شود و به متغیرهای تأیید دقیق مقصد نیاز دارد:

```bash
ACMS_ALLOW_DESTRUCTIVE_MIGRATIONS=1 \
ACMS_CONFIRM_DESTRUCTIVE_TARGET="host:port/database" \
npm run db:migrate:pg
```

این تأیید را فقط پس از بازبینی SQL و تهیه Backup بگذارید. اگر شک دارید، اجرا نکنید.
