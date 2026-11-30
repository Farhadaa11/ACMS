# Stage 64.4 — جلوگیری از برخورد مالکیت Device ID موبایل

## تغییر

در `integration-staging/mobile-auth-backend/lib/mobile/prisma-store.ts`، `prismaDeviceStore.upsert` دیگر از upsert بدون شرط مالک استفاده نمی‌کند.

- به‌روزرسانی دستگاه موجود با شرط هم‌زمان `id` و `userId` انجام می‌شود.
- اگر دستگاه متعلق به همان کاربر باشد، metadata به‌روزرسانی می‌شود.
- اگر دستگاه وجود نداشته باشد، ایجاد آن انجام می‌شود.
- اگر `id` قبلاً متعلق به کاربر دیگری باشد، ایجاد با کلید یکتا شکست می‌خورد و خطا بالا می‌رود؛ مالکیت قبلی بی‌صدا تغییر نمی‌کند.
- مسیر transaction برای جلوگیری از پنجرهٔ check-then-write استفاده شده است.

## تست

`node --test integration-staging/mobile-auth-backend/tests/request-core.test.mjs integration-staging/mobile-auth-backend/tests/prisma-device-store-guard.test.mjs`

نتیجه: 6/6 موفق.


`node --test android-app/tests/*.test.cjs`

نتیجه: 196/196 موفق.


## محدودیت تأیید

این تست‌ها adapter را با SQLite/PostgreSQL واقعی اجرا نکردند. تست جدید یک regression guard روی کد adapter است. اجرای DB integration و تست برخورد هم‌زمان روی دیتابیس واقعی همچنان لازم است.
