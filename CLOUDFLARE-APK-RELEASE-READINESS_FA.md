# وضعیت انتشار ACMS روی Cloudflare و APK

## خطای ثبت‌شده در تصویر

Cloudflare Build اجرای `npm run build` را شروع کرده و در `scripts/validate-production-env.mjs` متوقف شده است؛ علت دقیق، نبودن `DATABASE_URL` از نوع PostgreSQL است. این کنترل امنیتی باید حفظ شود. قراردادن مقدار SQLite، خاموش‌کردن اعتبارسنجی، یا قراردادن secret ساختگی راه‌حل قابل قبول نیست.

## محدودیت مهم معماری فعلی

ACMS یک برنامهٔ کامل Next.js با APIهای سروری است، نه یک وب‌سایت استاتیک. در کد فعلی Prisma با PostgreSQL/SQLite، ذخیره‌سازی فایل محلی، پردازش تصویر، اسکن ClamAV از طریق TCP، ابزارهای سیستم‌عامل برای PDF/پشتیبان‌گیری و چند مسیر وابسته به Node.js وجود دارد. Cloudflare Workers محیط اجرای Node server دائمی یا فایل‌سیستم پایدار و اتصال TCP دلخواه نیست. بنابراین صرفاً اضافه‌کردن `wrangler.jsonc` یا تغییر دستور Build، کل سامانه و APIها را روی Worker قابل اجرا نمی‌کند.

## معماری امن پیشنهادی

- Cloudflare: DNS، HTTPS، WAF، CDN و در صورت نیاز reverse proxy.
- Backend ACMS: سرور Node.js سازگار با Next.js، با دسترسی به PostgreSQL و سرویس‌های اسکن/فایل.
- Database: PostgreSQL با TLS و backup مستقل.
- فایل‌ها: فضای ذخیره‌سازی پایدار و خصوصی؛ نه cache عمومی Worker.
- موبایل: `EXPO_PUBLIC_ACMS_API_URL` باید آدرس HTTPS واقعی همان Backend باشد.

## پیش‌نیازهای لازم پیش از Deploy واقعی

1. آدرس HTTPS عمومی برای Backend ACMS.
2. PostgreSQL قابل دسترس با TLS و schema/migrations آماده.
3. secretهای واقعی و مستقل مطابق `.env.production.example`؛ هرگز داخل Git یا فایل ZIP عمومی قرار نگیرند.
4. سرویس ClamAV قابل دسترس و storage پایدار.
5. تست end-to-end وب و موبایل با همان API origin.

## ACMS MOBILE

بخش نصب/دانلود در صفحهٔ اصلی پس از footer سایت قرار می‌گیرد. اگر APK رسمی در `public/downloads/acms-android.apk` منتشر نشده باشد، صفحه این موضوع را صادقانه نشان می‌دهد و نصب PWA را پیشنهاد می‌کند. PWA از `/manifest.webmanifest`، آیکون‌های `public/icons` و `/sw.js` موجود استفاده می‌کند.

## ساخت APK

پروفایل `preview` در `android-app/eas.json` خروجی APK می‌دهد. پیش از اجرای `npm run build:android:preview` باید در محیط build مقدار `EXPO_PUBLIC_ACMS_API_URL` به Backend HTTPS واقعی اشاره کند و ورود EAS تأیید شده باشد. بدون Backend قابل دسترس، ساخت APK ممکن است انجام شود اما اپلیکیشن قادر به اتصال به سامانه نخواهد بود؛ بنابراین APK نمایشی با API جعلی ساخته نمی‌شود.
