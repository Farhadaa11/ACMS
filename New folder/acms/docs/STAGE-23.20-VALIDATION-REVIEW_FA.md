# ACMS Stage 23.20 — بازبینی اعتبارسنجی ارتقای امنیتی

## مبنا و دامنه
- مبنا: Stage 23.19، ساخته‌شده بر اساس Stage 23.18 ارائه‌شده در گفتگو.
- این مرحله کد اجرایی برنامه را تغییر نمی‌دهد؛ گزارش اعتبارسنجی، لاگ‌های واقعی این محیط و یک اجراکنندهٔ PowerShell برای تکمیل بررسی روی Windows اضافه می‌کند.
- نسخه‌های قبلی و فایل مبنا دست‌نخورده باقی مانده‌اند.

## آزمون‌های واقعی در محیط فعلی

| فرمان | نتیجه واقعی |
|---|---|
| `npm run test:infra` | **106 PASS، 0 FAIL** |
| `npm run readiness` | **79 PASS، 0 Error، 3 Warning** |
| `npm test` | اجرا نشد؛ `tsx: not found` چون `node_modules` در محیط بررسی وجود ندارد |
| `npm run build` | در prebuild متوقف شد؛ `@vladmandic/face-api` نصب نیست |
| `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` | پس از 180 ثانیه timeout شد؛ lockfile ساخته نشد |
| `npm audit` روی Stage 23.19 | اجرا نشد؛ به‌علت timeout نصب و نبود lockfile/node_modules قابل نتیجه‌گیری نیست |

لاگ‌های کامل آزمون‌ها در `docs/evidence-23.20/` قرار دارند.

## بازبینی ایستا
- جست‌وجوی تمام کاربردهای `cookies()` و `headers()` در `app/` و `lib/` انجام شد؛ سه محل استفاده باقی‌مانده با `await` هستند.
- جست‌وجوی `params` در صفحات و Route Handlerهای پویا انجام شد؛ contextهای پارامتر به `Promise` و destructuring به `await` منتقل شده‌اند.
- `searchParams` در صفحهٔ تاریخ به‌صورت Promise و awaited مصرف می‌شود.
- دو کاربرد `z.record` با امضای دوپارامتری Zod 4 تنظیم شده‌اند.
- بسته‌های هدف در `package.json` ثابت شده‌اند: Next 15.5.29، Sharp 0.35.5، Zod 4.6.7 و PostCSS 8.5.23؛ override سراسری PostCSS نیز ثبت شده است.
- این بررسی ایستا جایگزین TypeScript typecheck، تست runtime یا Build واقعی نیست.

## ابزار تکمیل اعتبارسنجی در Windows
فایل `scripts/validate-stage23.20.ps1` اضافه شده است. پس از استخراج آرشیو در پوشه‌ای مستقل، PowerShell را در ریشه پروژه باز کرده و اجرا کنید:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\validate-stage23.20.ps1
```

این اسکریپت:
1. Node.js را از نظر حداقل نسخه 20.9 بررسی می‌کند.
2. `npm install` را اجرا می‌کند تا lockfile واقعی از registry ساخته شود.
3. `npm ci` را برای نصب تمیز و قابل تکرار اجرا می‌کند.
4. نسخه‌های واقعی بسته‌ها، `npm audit`، `npm test` و `npm run build` را اجرا و لاگ می‌کند.
5. گزارش‌ها را در `validation-results-stage23.20/` ذخیره می‌کند.

در صورت شکست نصب یا ساخته‌نشدن lockfile، اسکریپت متوقف می‌شود. شکست Audit/Test/Build ثبت می‌شود و در پایان کد خروج غیرصفر می‌دهد.

## گیت‌های باز
- Lockfile واقعی هنوز باید با npm registry در محیط Windows ساخته و بازبینی شود.
- `npm audit` پس از نصب Stage 23.19 باید صفر آسیب‌پذیری قابل رفع گزارش کند؛ در غیر این صورت نسخه‌ها و زنجیرهٔ وابستگی باید دوباره بررسی شوند.
- `npm test` و `npm run build` باید روی Stage 23.19/23.20 واقعاً موفق شوند.
- آزمون واقعی PostgreSQL، migration baseline و انتقال SQLite، backup/restore، ClamAV/EICAR، SSRF شبکه‌ای و concurrency چندپردازه‌ای همچنان گیت‌های محیط staging هستند.

## ایمنی
- این مرحله دیتابیس را لمس نمی‌کند، migration اجرا نمی‌کند، backup واقعی نمی‌گیرد و deployment انجام نمی‌دهد.
- هیچ Secret یا Connection String به آرشیو افزوده نشده است.
- تا بسته‌شدن گیت‌های بالا، ACMS برای Production تأیید نشده است.
