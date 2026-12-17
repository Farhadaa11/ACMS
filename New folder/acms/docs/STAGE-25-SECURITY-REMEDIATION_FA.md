# ACMS — مرحلهٔ ۲۵: گزارش اصلاحات امنیتی (بخش اجراشده)

> وضعیت صادقانه: این محیط به شبکه دسترسی نداشت؛ `npm ci`، `tsc`، `lint`، `build`، PostgreSQL و ClamAV **اجرا نشدند**. فقط تست‌های خالص (tsx/node) اجرا شد.

## ۱. CSP مبتنی بر nonce (`lib/csp-core.ts`، `middleware.ts`)
- مشکل تأییدشده: سیاست قبلی `script-src 'unsafe-inline' 'unsafe-eval'` داشت و فقط Report-Only بود.
- اصلاح: nonce تصادفی ۱۲۸ بیتی برای هر درخواست، `'strict-dynamic'`، حذف `unsafe-inline` از script-src، حذف `unsafe-eval` در production (فقط dev). `wasm-unsafe-eval` برای مدل چهره حفظ شد.
- Rollout امن: پیش‌فرض همان Report-Only (+ بخش کم‌ریسک اجباری)؛ با `CSP_ENFORCE=1` سیاست کامل اجباری می‌شود. **قبل از فعال‌سازی** همهٔ صفحات اصلی (ورود، ثبت‌نام، لایو‌نس چهره، پرداخت، داشبوردها) را در مرورگر و با گزارش‌های Report-Only بررسی کنید؛ این آزمون مرورگری اینجا انجام نشد.
- استثنای مستند: `style-src 'unsafe-inline'` (استایل تم و style attribute). اسکریپت‌های JSON-LD از نوع داده‌اند و تحت script-src اجرا نمی‌شوند.
- نکتهٔ Next.js: nonce فقط روی صفحات رندر پویا تزریق می‌شود؛ صفحات کاملاً ایستا ممکن است در حالت enforce اسکریپت بلاک‌شده داشته باشند → همین دلیل نگه‌داشتن Report-Only تا تأیید.

## ۲. CSRF (`lib/csrf-core.ts`)
- درخواست تغییردهنده با `Sec-Fetch-Site: same-site` و بدون Origin (مثلاً زیردامنهٔ دیگر) اکنون رد می‌شود.
- معافیت `/api/cron/*` اکنون فقط با هدر `Authorization: Bearer` برقرار است؛ اعتبار secret همچنان در هر route با `bearerMatches` (زمان‌ثابت، حداقل ۲۴ نویسه) بررسی می‌شود. چهار route cron بازبینی شد و همه 401 می‌دهند.
- پذیرش درخواست بدون Origin و بدون Sec-Fetch-Site (کلاینت غیرمرورگری) عمداً حفظ شد؛ ریسک باقی‌مانده: مرورگرهای بسیار قدیمی.

## ۳. DevOps
- `.github/workflows/ci.yml`: npm ci، prisma generate/validate، lint، tsc، test، test:infra، build، `npm audit`. (اجرا نشده؛ نیازمند commit شدن `package-lock.json`.)
- `compose.yaml`: `stop_grace_period: 30s` و چرخش لاگ json-file. (اعتبار YAML بررسی شد، با Docker اجرا نشد.)

## ۴. تست‌ها
- جدید: `tests/csp-core.test.ts` (۷ تست) و `tests/health-core.test.ts` (۲ تست)؛ health عمومی اکنون فقط status برمی‌گرداند (جزئیات با Bearer) و در `npm test` ثبت شد.
- اجرای واقعی: همهٔ فایل‌های `.ts` فهرست `npm test` با tsx → ۴۰۵ تست، ۴۰۰ pass، ۰ fail (۵ مورد skip/todo). تست‌های `.mjs` زیرساخت جداگانه اجرا شد (نتیجه در پاسخ چت).

## ۵. انجام‌نشده (نیازمند شبکه/زیرساخت/تصمیم)
lockfile و `npm ci`، audit وابستگی‌ها، baseline مهاجرت Prisma روی PostgreSQL واقعی، تست‌های integration/E2E/مرورگر، بازبینی خط‌به‌خط ~۹۵ route، رمزنگاری/KMS، ماژول‌بندی `src/modules`، متریک/Correlation ID، درگاه بانکی (طبق قانون غیرفعال بماند).
