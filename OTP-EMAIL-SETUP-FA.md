# فعال‌سازی OTP ایمیلی ACMS

این مرحله OTP ایمیلی را با Resend متصل می‌کند. ارسال ایمیل فقط وقتی فعال می‌شود که همه موارد زیر برقرار باشد:

- `OTP_LOGIN_MODE=optional` یا `required`
- ایمیل حساب کاربری در ستون `User.email` ثبت شده باشد
- ایمیل در `User.emailVerifiedAt` تأیید شده باشد (به‌صورت پیش‌فرض خالی است)
- `RESEND_API_KEY` و `OTP_EMAIL_FROM` تنظیم باشند

اگر ایمیل تأییدشده و سرویس ایمیل تنظیم نشده باشد، مسیر قبلی روبیکا حفظ می‌شود. در حالت required، کاربر بدون ایمیل تأییدشده یا روبیکای متصل، مسدود می‌شود.

نمونه env:

```env
OTP_LOGIN_MODE=required
RESEND_API_KEY=re_xxxxxxxxx
OTP_EMAIL_FROM=ACMS Security <security@your-verified-domain.example>
```

`OTP_EMAIL_FROM` باید فرستنده‌ای باشد که در Resend مجاز/تأیید شده است. ایمیل مقصد از حساب کاربر در دیتابیس خوانده می‌شود و هرگز از درخواست کلاینت گرفته نمی‌شود.

مهاجرت Prisma: `prisma/migrations/20261130123000_user_email_otp/migration.sql`

برای ایمیل `farhadlyzhy252@gmail.com` باید ایمیل روی حساب صحیح ثبت و پس از تأیید مالکیت، `emailVerifiedAt` تنظیم شود. این محیط دسترسی به دیتابیس زنده یا کلید Resend ندارد؛ بنابراین ایمیل/OTP واقعی ارسال نشده است.

## فعال‌سازی پیش‌فرض برای نصب تولیدی جدید (Stage 64.22)

اسکریپت `scripts/generate-secrets.mjs` برای فایل `.env.production` نصب جدید اکنون این تنظیم را تولید می‌کند:

```env
OTP_LOGIN_MODE=required
OTP_PEPPER=<secret generated automatically>
EMAIL_OTP_ENABLED=true
RESEND_API_KEY=
OTP_EMAIL_FROM=
```

برای تکمیل فعال‌سازی واقعی، `RESEND_API_KEY` و `OTP_EMAIL_FROM` را در `.env.production` قرار دهید. فرستنده باید دامنه/آدرس تأییدشده Resend باشد. اعتبارسنج Production در صورت فعال بودن ایمیل OTP و خالی/نامعتبر بودن تنظیمات، deployment را متوقف می‌کند؛ بنابراین سرویس با تنظیم ناقص بالا نمی‌آید. کد ورود فقط برای حسابی ایمیل می‌فرستد که ایمیل آن در DB ثبت و `emailVerifiedAt` آن تأیید شده باشد.

در Compose توسعه، Email OTP خاموش باقی می‌ماند و برای دیتابیس/حساب نمونه استفاده نمی‌شود.
