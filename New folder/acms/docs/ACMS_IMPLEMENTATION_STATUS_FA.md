# گزارش توسعه ACMS — مبنا: بسته Enterprise 2.0

> **یادداشت تاریخی:** این گزارش وضعیت نسخهٔ اولیه را ثبت می‌کند. از Stage 23.15 مسیر پیش‌فرض PostgreSQL استاندارد است؛ برای تنظیمات و راه‌اندازی فعلی به `POSTGRESQL_PORTABILITY_FA.md` مراجعه کنید.

## بررسی اولیه
- Next.js 14 / React 18 / TypeScript / Prisma 5.22
- دیتابیس فعلی SQLite (`DATABASE_URL=file:./dev.db`)
- احراز هویت فعلی نام‌کاربری/رمز با bcrypt و JWT در کوکی HttpOnly
- مدل‌های درخواست کنسولی، خدمات، اسناد، رویدادها، پرداخت، فاکتور، AuditLog و پنل Super Admin حفظ شده‌اند.

## تغییرات افزوده در این نسخه کاری
- ترجیح زبان به User (`fa`, `ps`, `en`)
- توسعه Consulate با کشور، نشانی، مختصات، تماس، ساعات کاری، تعطیلات و ظرفیت روزانه
- ApplicantProfile برای داده‌های اقامت و مشخصات متقاضی
- ConsulateJurisdiction برای قواعد صلاحیت با اولویت
- ConsulateService برای سرویس مجاز، ظرفیت و مدت
- AppointmentSlot و Appointment برای پایه رزرو وقت
- OTPVerification برای hash، انقضا، مصرف یک‌باره و شمار تلاش
- Notification برای صف و گزارش تحویل
- AssignmentHistory برای تاریخچه تخصیص
- قرارداد سمت سرور NotificationProvider و provider عدم‌پیکربندی‌شده که ارسال موفق جعلی گزارش نمی‌کند

## هشدارهای مهم
- این تغییرات مدل داده هستند؛ تا زمانی که migration/push در محیط پشتیبان‌گیری‌شده اجرا نشده، دیتابیس عملیاتی تغییر نکرده است.
- OTP از طریق Bale بدون مشخصات رسمی API و توکن قابل ارسال نیست. Provider فعلی صریحاً `NOT_CONFIGURED` برمی‌گرداند.
- SQLite برای رزرو پرترافیک و چندنمونه‌ای محدودیت دارد. پیش از بهره‌برداری چندکنسولگری، PostgreSQL و تراکنش/قفل ظرفیت باید عملیاتی و آزمون شوند.
- شماره پاسپورت و شناسه ملی باید با رمزنگاری برنامه‌ای AEAD و کلید مدیریت‌شده خارج از DB ذخیره شوند؛ مدل فعلی فقط فیلدهای پایه را فراهم می‌کند.
- OTP و محدودیت نرخ باید در ذخیره‌ساز مشترک مانند Redis پیاده شوند تا در چند instance قابل اتکا باشند.

## اجرای محلی
```bash
cp .env.example .env
npm install
npx prisma validate
npx prisma generate
# پس از پشتیبان‌گیری از DB:
npx prisma db push
npm run dev
```

## متغیرهای موجود/موردنیاز
- `DATABASE_URL`
- `AUTH_SECRET` (حداقل ۳۲ بایت تصادفی)
- `APP_URL`
- `DEMO_MODE`
- `BALE_BOT_TOKEN` و `BALE_API_BASE_URL` (پس از تأیید API رسمی)
- `OTP_PEPPER` (secret مستقل برای HMAC/hash)
- `DOC_ENC_KEY`
- `CRON_SECRET`

## وضعیت آزمون
اعتبارسنجی Prisma و build باید در محیط دارای Node/npm و نصب وابستگی‌ها اجرا شود؛ آزمون‌های واحد (۲۲ فایل) بدون وابستگی خارجی اجرا شدند: ۲۷۷ موفق و ۰ ناموفق؛ `upload-sanitize` بدون بستهٔ sharp SKIP می‌شود. `next build` و `prisma validate` هنوز در محیط دارای شبکه اجرا نشده‌اند.


## اصلاحات امنیتی بسته بازبینی ۲۰۲۶-۱۱-۰۵
- کلید JWT پیش‌فرض حذف شد؛ `AUTH_SECRET` حداقل ۳۲ بایت لازم است.
- fallback کلید رمزگذاری اسناد به AUTH_SECRET/کلید ثابت حذف شد؛ `DOC_ENC_KEY` مستقل حداقل ۳۲ بایت لازم است.
- seed حساب‌های دمو فقط خارج Production و با `DEMO_MODE=true` مجاز است.
- دوربین برای همان origin در Permissions-Policy مجاز شد؛ ماژول liveness (چرخش چپ/راست، نگاه بالا/پایین؛ بدون مرحلهٔ پلک‌زدن) پیاده‌سازی و آزمون شده است (`lib/face/liveness.ts`، `tests/face*.test.ts`، `tests/biometric.test.ts`).
- گزارش ممیزی: `docs/SECURITY_AUDIT_FA_2026-11-05.md`.


## بازبینی ۲۰۲۶-۱۱-۱۶
- مسیرهای register، pay، pay/callback، complaints، track و appointments (POST) از محدودکنندهٔ نرخ در حافظه به `rateLimitShared` (مبتنی بر دیتابیس) منتقل شدند تا با چند نمونه و راه‌اندازی مجدد قابل اتکا باشند. تمام مسیرهای `app/api` اکنون از `rateLimitShared` استفاده می‌کنند و هیچ فراخوانی محدودکنندهٔ حافظه‌ای باقی نمانده است. در قطعی دیتابیس، `rateLimitShared` به محدودسازی محلی (در حافظه) برمی‌گردد؛ این رفتار باید پیش از بهره‌برداری آزمون شود.
- پیش از بهره‌برداری: مهاجرت از SQLite به PostgreSQL و آزمون قفل ظرفیت وقت‌ها.
