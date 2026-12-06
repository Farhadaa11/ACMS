# گزارش پیاده‌سازی STAGE64.28 — احراز هویت مشترک وب و موبایل

## انجام‌شده
- API مشترک بازیابی رمز در Backend اصلی Next.js ایجاد شد.
- بازیابی از ایمیل تأییدشده یا موبایل تأییدشده انتخاب می‌شود؛ مقصد از حساب دیتابیس گرفته می‌شود، نه از ورودی جدید کاربر.
- OTP شش‌رقمی، اعتبار ۵ دقیقه، حداکثر ۵ تلاش، هش HMAC، کد یکبارمصرف و token reset کوتاه‌عمر/یکبارمصرف اضافه شد.
- محدودیت درخواست بر IP، identifier و user اضافه شد.
- Password reset با bcrypt cost 12؛ افزایش sessionVersion و لغو نشست‌های موبایل در تراکنش اضافه شد.
- APIهای تأیید شماره موبایل برای کاربر authenticated اضافه شد؛ شماره‌های قدیمی خودکار verified نمی‌شوند.
- صفحه بازیابی رمز وب و Expo Mobile به APIهای مشترک متصل شد.
- لینک بازیابی رمز به صفحه ورود وب و موبایل اضافه شد.
- صفحه Profile موبایل بخش تأیید شماره برای فعال‌سازی بازیابی SMS دارد.
- فیلد `phoneVerifiedAt` در سه schema Prisma اضافه و migration PostgreSQL ایجاد شد.
- مستندات env، قرارداد adapter پیامک، deployment و امنیت اضافه شد.

## API
- `POST /api/auth/password-recovery/start`
- `POST /api/auth/password-recovery/verify`
- `POST /api/auth/password-recovery/reset`
- `POST /api/auth/phone-verification/start` (authenticated)
- `POST /api/auth/phone-verification/verify` (authenticated)

## آزمون‌های اجراشده
- TypeScript syntax/transpile check روی فایل‌های تغییرکرده: PASS.
- `tests/password-recovery-core.test.ts`: 4/4 PASS.
- `tests/password-recovery-wiring.test.mjs`: 5/5 PASS.
- `package.json` JSON parse: PASS.

## آزمون‌های اجرا نشده
- Full TypeScript typecheck, Next production build, Expo build, full existing test suite و Prisma validation اجرا نشدند؛ نصب وابستگی‌ها با `npm ci --ignore-scripts` در محیط فعلی timeout شد و node_modules اجرایی/کامل در دسترس نبود.
- ارسال واقعی ایمیل/SMS، اتصال دیتابیس، migration روی دیتابیس زنده و آزمون روی دستگاه تأیید نشده است.

## نیازهای پیکربندی
- `PASSWORD_RECOVERY_PEPPER` (حداقل 32 بایت؛ یا fallback موجود `OTP_PEPPER`)
- `RESEND_API_KEY` و `OTP_EMAIL_FROM` برای ایمیل
- `SMS_RECOVERY_API_URL` و `SMS_RECOVERY_API_TOKEN` برای SMS
- Adapter SMS در حال حاضر قرارداد POST `{to,message}` با Bearer token دارد؛ payload باید با Provider منتخب تطبیق داده شود.

## گام‌های deployment
1. فایل env نمونه را باز کنید و secretها را در محیط سرور تنظیم کنید؛ secretها را در Git نگذارید.
2. برای PostgreSQL migration مربوط به `phoneVerifiedAt` را با workflow استاندارد پروژه اجرا کنید.
3. Prisma Client را از schema هدف تولید کنید.
4. npm ci را در محیط شبکه‌دار اجرا کنید.
5. typecheck، تست‌های پروژه، Next build و Expo build را اجرا کنید.
6. providerهای ایمیل/SMS را در محیط staging تست کنید؛ شماره‌های موجود تا زمان تأیید، برای recovery SMS قابل استفاده نیستند.
