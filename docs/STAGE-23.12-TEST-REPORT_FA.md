# گزارش تست Stage 23.12

تاریخ اجرا: 2026-11-16

## تغییرات اعتبارسنجی محیط Production
- الزام DOC_ENC_KEY حداقل ۳۲ بایت.
- استقلال کلیدهای DOC_ENC_KEY، BACKUP_ENC_KEY، ID_ENC_KEY و ID_HASH_KEY.
- اعتبارسنجی APP_URL در صورت تنظیم و الزام HTTPS.
- اعتبارسنجی CRON_SECRET در صورت تنظیم (حداقل ۲۴ بایت).
- اعتبارسنجی OTP_LOGIN_MODE و الزام OTP_PEPPER در حالت optional/required.
- اندازه‌گیری طول secretها بر اساس بایت UTF-8.

## نتایج واقعی

| فرمان | نتیجه |
|---|---|
| node --check scripts/validate-production-env.mjs | موفق |
| node --check tests/production-env.test.mjs | موفق |
| npm run test:infra | ۴۳ موفق، صفر ناموفق |
| npm run readiness | ۲۷ موفق، صفر خطا، ۳ هشدار |
| npm test | Exit 127؛ `tsx: not found` |
| npm run build | Exit 1؛ وابستگی `@vladmandic/face-api` نصب نیست |
| npm ping | ناموفق؛ `EAI_AGAIN` برای registry.npmjs.org |

## سه هشدار readiness
1. package-lock.json موجود نیست.
2. تاریخچه migration PostgreSQL وجود ندارد.
3. node_modules موجود نیست.

## محدودیت و ایمنی
- تست زیرساخت با Node.js v22.16.0 و npm 10.9.2 اجرا شد.
- هیچ Lockfile ساختگی ایجاد نشده است.
- هیچ اتصال به PostgreSQL یا Production انجام نشد.
- هیچ migration، backup/restore یا تغییر دیتابیس اجرا نشد.
- npm test کامل و Next.js build تا نصب وابستگی‌ها قابل تأیید نیستند.
