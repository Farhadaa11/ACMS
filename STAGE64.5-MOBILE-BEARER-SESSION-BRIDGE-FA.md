# ACMS Stage 64.5 — پل نشست Bearer موبایل به getSession

## تغییرات
- `getSession()` در حضور Authorization header فقط Bearer موبایل را بررسی می‌کند و هرگز به کوکی مرورگر fallback نمی‌کند.
- Bearer فقط با قالب محدود و `X-ACMS-Channel: mobile` پذیرفته می‌شود.
- اعتبار توکن با SessionService موبایل بررسی می‌شود؛ سپس کاربر از DB خوانده می‌شود و active و CITIZEN بودن دوباره کنترل می‌شود.
- نشست‌ها channel دارند (`mobile` یا `web`) تا مسیرهای مجاز بتوانند کانال را تشخیص دهند.
- `actor()` برای مسیرهای مجوز کارکنان، نشست mobile را رد می‌کند.
- سه تست Regression برای bridge، عدم fallback، و رد شدن mobile از actor اضافه شد.

## تست‌ها
- `node --test tests/mobile-bearer-session-bridge.test.mjs`: 3/3 موفق
- `node --test integration-staging/mobile-auth-backend/tests/request-core.test.mjs integration-staging/mobile-auth-backend/tests/prisma-device-store-guard.test.mjs`: 6/6 موفق


## محدودیت‌ها
- این تست‌ها Regression/Source-guard هستند؛ اجرای Integration با Next.js و Prisma و دیتابیس در این محیط انجام نشده است.
- ورود موبایل همچنان به WebAuthPort واقعی متصل نشده و Adapter موجود fail-closed است. بنابراین این تغییر پل احراز نشست را اضافه می‌کند، نه تکمیل Login.
- Build کامل TypeScript/Next، Prisma Generate و PostgreSQL/SQLite integration در این محیط تأیید نشده‌اند.
