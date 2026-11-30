# Stage 36 — بازبینی نهایی و تست پایانی (وضعیت: Partial — مسدود در محیط ساخت)

تاریخ: ۲۰۲۶-۱۱-۲۲. مبنا: ZIP «ACMS-stage35-part2». معیار: بند ۱۴ پرامپت اصلی. **این پروژه هنوز «Production Ready» اعلام نمی‌شود.**

## آنچه واقعاً اجرا شد (در همین محیط)
| بررسی | دستور | نتیجه |
|---|---|---|
| تست واحد/ایستا (همهٔ فایل‌ها) | `npm test` | ۶۹۵ تست: **۶۹۰ موفق، ۰ ناموفق، ۵ رد‌شده** (۵ تست تصویر واقعی؛ `sharp` در `node_modules` پروژه نصب نیست) |
| تست‌های زیرساخت | `npm run test:infra` | ۱۰۶ + ۱۸ + ۲ + ۵ موفق، ۰ ناموفق |
| ممیزی ایستای ۱۰۳ مسیر API | `tests/api-route-guards.test.ts` (موجود) + بازبینی دستی هر ۴۴ handlerی که الگوی نگهبان مستقیم نداشتند | همه یا نگهبان دارند (`guard()` محلی، `requireAfghanCitizen`، `getSession` در helper) یا در فهرست عمومی مستند هستند (`track`، `media/[id]`، `complaints`، `pay/callback`، مسیرهای pre-auth). موردی بدون نگهبان یافت نشد |
| **جدید:** اتصال UI↔API (ایستا) | `tsx --test tests/ui-api-wiring.test.ts` | ۴ تست؛ ۱۲۹ نقطهٔ فراخوانی کلاینت، همه به route موجود با متد صادرشده می‌رسند. ۲ جهش عمدی (URL غلط، متد غلط) هر دو گرفته شد و فایل بازگردانده شد |
| تایپ‌چک جزئی | `tsc` با shim برای react/next/prisma/zod | روی `lib/**`، پنل‌ها و routeهای Workflow/SLA/Assignment: خطای واقعی ۰؛ ۳۹ خطای باقی‌مانده همگی ناشی از shim یا ماژول‌های نصب‌نشده (`jose`، `next`) |

محدودیت صریح: تایپ‌چک جزئی **جایگزین** `tsc` کامل با تایپ‌های واقعی نیست؛ تست جدید **ایستا** است و جای E2E مرورگری را نمی‌گیرد.

## وضعیت معیارهای پذیرش نهایی
| معیار | وضعیت |
|---|---|
| وابستگی‌ها نصب شده | NOT VERIFIED — بدون اینترنت (`npm ci`) |
| lockfile معتبر | **Blocked** — `package-lock.json` وجود ندارد؛ `npm run lockfile:generate` به رجیستری نیاز دارد |
| `prisma validate` (سه Schema) | NOT VERIFIED — Prisma CLI نصب نیست (`npm run db:validate:pg`) |
| Migration روی PostgreSQL واقعی | **Blocked** — `prisma/migrations/` (Baseline) تولید نشده؛ PostgreSQL در محیط نیست |
| TypeScript کامل بدون خطا | NOT VERIFIED |
| Unit tests | انجام شد (بالا) |
| Integration با PostgreSQL (`test:engines:pg`, `test:payment:pg`) | NOT VERIFIED |
| API/HTTP (۴۰۱/۴۰۳/۴۰۴/۴۲۹)، E2E، Performance | NOT VERIFIED — نیازمند برنامهٔ در حال اجرا |
| Security Tests | فقط ایستا/واحد انجام شد؛ HTTP-level NOT VERIFIED |
| `next build` | NOT VERIFIED |
| Docker Compose + Health Check | NOT VERIFIED — Docker در محیط نیست |
| Workflow/Assignment/SLA با دیتابیس واقعی | NOT VERIFIED (تست‌ها با db درون‌حافظه‌اند) |
| UI به API واقعی متصل | ایستا تأیید شد؛ رفتار مرورگری NOT VERIFIED |

## تست پایانی روی دستگاه شما (به ترتیب؛ هر مرحله‌ای که خطا داد خروجی کاملش را بفرستید)
```powershell
npm install
npm run lockfile:generate        # package-lock.json را بازبینی کنید
npm run db:validate:pg
$env:ACMS_ALLOW_CREATE_PG_BASELINE="1"; $env:ACMS_PG_BASELINE_TARGET="disposable"
npm run db:baseline:pg           # migration.sql را بازبینی کنید
npm test
npm run test:infra
.\scripts\prepare-docker-env.ps1
docker compose config
docker compose build --pull
docker compose up -d
npm run db:preflight:pg          # فقط پس از Backup
npm run db:migrate:pg
npm run test:engines:pg          # فقط روی دیتابیس آزمایشی
npm run test:payment:pg
npm run build
```
جزئیات و هشدارها (از جمله هرگز `docker compose down -v`): `docs/RUN-LOCAL-WINDOWS-FA.md`.

## هنوز نیست
- Baseline مهاجرت، lockfile، E2E مرورگری، تست عملکرد: Blocked/NOT VERIFIED تا اجرای بالا.
- ترجمهٔ en/ps پنل‌های کارمندی: تصمیم سیاستی (بخش دوم Stage 35).
- بازبینی خط‌به‌خط داشبوردهای شعبه/مالی/شهروند و گزارش‌ها.

---

## افزوده (همان روز): بازبینی دستی و تطبیق ایستا
| بررسی | نتیجه |
|---|---|
| تطبیق `prisma/postgres-constraints/004` و `005` با `schema.postgres.prisma` (جدول‌ها و ستون‌ها) | ۶۲ مدل خوانده شد؛ **۰ ناسازگاری**. (ایستا؛ اجرای SQL روی PostgreSQL هنوز NOT VERIFIED) |
| سازگاری Trigger «نسخهٔ منتشرشده تغییرناپذیر» با کد | درج گام فقط بعد از ساخت نسخهٔ `DRAFT` انجام می‌شود؛ تنها حذف گام در `replace-draft` است؛ رابطهٔ `WorkflowStep→WorkflowVersion` از نوع `Restrict` است (حذف آبشاری که Trigger را بشکند وجود ندارد) |
| بازبینی `app/api/pay` و `app/api/pay/callback` | مبلغ از فاکتور سمت سرور؛ رزرو اتمی `UNPAID→PENDING_APPROVAL`؛ Callback با اصالت + تطبیق مبلغ + استعلام + یکتایی `gatewayTxId` (قید یکتای دیتابیس داور نهایی). ایراد کدی یافت نشد |

### یافته‌های نیازمند تصمیم شما
1. **پرونده‌های قدیمی بدون مالک (`userId = null`):** `canActOnRequest` مقدار `ANON_LEGACY` می‌دهد و هر کس کد رهگیری را بداند می‌تواند پرداخت آن را شروع کند. مبلغ از فاکتور است پس خطر مالی ندارد، ولی در حالت `MANUAL` می‌تواند رسید نادرستی ثبت کند و پرونده تا رد توسط واحد مالی در `PENDING_APPROVAL` بماند. اولویت: پایین. راه‌حل پیشنهادی: بستن مسیر برای پرونده‌های بدون مالک پس از مهاجرت داده‌ها، یا الزام به تأیید ایمیل/OTP.
2. **`prisma/seed.ts` هیچ تعریف Workflow پیش‌فرضی نمی‌سازد** (و `maxActiveCases` را نیز تنظیم نمی‌کند). روی نصب تازه، شروع Workflow تا زمانی که مدیر یک تعریف را در پنل بسازد و منتشر کند `NO_PUBLISHED_VERSION` برمی‌گرداند. رفتار فعلی مستند و عمدی به نظر می‌رسد؛ برای تست پایانی ابتدا از پنل «گردش‌کار، تخصیص و SLA» یک تعریف بسازید و منتشر کنید.


---

## افزوده (دور سوم): تست جعبه‌سیاه HTTP روی سرور واقعی — `scripts/http-smoke.mjs`
اجرا (پس از بالا آمدن برنامه، بدون کوکی/توکن و بدون نوشتن داده):
```powershell
node scripts/http-smoke.mjs http://127.0.0.1:3000          # یا: npm run test:smoke -- http://127.0.0.1:3000
node scripts/http-smoke.mjs http://127.0.0.1:3000 --rate   # + Rate Limit (IP شما حدود یک دقیقه محدود می‌شود)
```
خروجی: جدول ترمینال + `smoke-report.json`؛ کد خروج ۱ اگر FAIL باشد. **PASS** رفتار درست، **WARN** نتیجهٔ نامشخص برای بازبینی دستی، **FAIL** مشکل واقعی.

چه چیزی را می‌سنجد (روی همهٔ handlerهای کشف‌شده از `app/api`، ~۱۴۰ مورد):
- `/api/health`: ۲۰۰ با `status=ok` (دیتابیس + ذخیره‌سازی)، و افشاءنشدن جزئیات داخلی بدون Bearer.
- هر مسیر/متد غیرعمومی بدون نشست → ۴۰۱/۴۰۳ (۲xx/۳xx/۵xx = FAIL؛ ۴۰۴/۴۰۰ = WARN).
- مسیرهای `/api/cron/*` بدون Bearer و با Bearer غلط → رد.
- CSRF: `Origin` بیگانه، `Origin: null`، `Sec-Fetch-Site: cross-site` روی `POST /api/auth/login` → ۴۰۳.
- هدرهای امنیتی (`nosniff`، فریم، `Referrer-Policy`، CSP) و `no-store` روی API.
- نبود Stack Trace/Prisma در هیچ پاسخی؛ `track` با کد نامعتبر ۴۰۰؛ `pay/callback` با داده جعلی هرگز ۲xx نمی‌دهد.
- صفحات `/super`، `/dashboard`، `/account`، `/pay`، `/documents/x` بدون نشست ریدایرکت/۴۰۱/۴۰۳.

**محدودیت صریح:** نشست معتبر ندارد؛ رفتار نقش‌ها، IDOR با دو حساب، تخصیص/Workflow/SLA از طریق HTTP و پرداخت واقعی را نمی‌سنجد (همچنان E2E با حساب‌های آزمایشی لازم است).

**وضعیت راستی‌آزمایی:** خود ابزار با `tests/http-smoke.test.mjs` (۱۶ تست، همه موفق) روی یک سرور ساختگی آزموده شد: سرور درست PASS می‌شود و ۱۲ نقص تزریقی (مسیر ادمین باز، Stack Trace، خطای ۵۰۰، نشت health، cron باز، CSRF خاموش، هدر/CSP/no-store حذف‌شده، callback باز، نبود Rate Limit، سرور در دسترس نبود) هرکدام FAIL می‌شوند. **اجرای آن روی برنامهٔ واقعی ACMS: NOT VERIFIED** تا اجرا روی سرور شما.
