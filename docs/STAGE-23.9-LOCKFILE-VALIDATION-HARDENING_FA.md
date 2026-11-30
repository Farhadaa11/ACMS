# مرحله ۲۳.۹ — مقاوم‌سازی اعتبارسنجی Lockfile

## هدف

این مرحله مسیر آماده‌سازی Lockfile را بدون حدس‌زدن نسخه یا integrity hash تقویت می‌کند. هیچ Lockfile تولیدشده‌ای در این محیط ادعا نمی‌شود.

## اصلاحات

1. بررسی دسترسی رجیستری با `npm ping` انجام می‌شود تا تنظیمات خود npm از جمله registry، proxy، CA و احراز هویت در preflight و نصب یکسان اعمال شوند.
2. پروتکل رجیستری به HTTP یا HTTPS محدود شده است.
3. اعتبارسنجی علاوه بر تطابق dependencyهای مستقیم در metadata ریشه، تمام رکوردهای نصب‌شده در `packages` را بررسی می‌کند و وجود نسخه دقیق، منبع دریافت و integrity hash را الزامی می‌داند.
4. رکوردهای ویژه npm از نوع link و bundled از الزام metadata رجیستری مستثنا هستند.
5. تست‌های منفی برای metadata ناقص بسته‌های انتقالی، lockfileVersion نامعتبر و تست مثبت برای رکورد link افزوده شده‌اند.

## اجرای امن

```bash
npm run test:infra
npm run lockfile:generate
```

فرمان دوم فقط در محیطی اجرا شود که رجیستری npm از طریق تنظیمات معتبر npm قابل دسترسی باشد. تولید Lockfile نیازمند دریافت metadata واقعی رجیستری است؛ بنابراین این مرحله hash یا نسخه‌ای را تولید یا حدس نمی‌زند.

پس از تولید Lockfile باید آن را بازبینی کرد و سپس در workspace تمیز و غیر Production اجرا کرد:

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build
npm run readiness
```

## نتیجه و محدودیت

در محیط اجرای فعلی `npm ping` با خطای DNS (`EAI_AGAIN` برای `registry.npmjs.org`) شکست می‌خورد. بنابراین Lockfile هنوز تولید نشده، نصب clean انجام نشده و تست کامل و Build قابل تأیید نیستند.

هیچ اتصال یا تغییری در Production، هیچ migration و هیچ انتقال داده‌ای انجام نشده است.
