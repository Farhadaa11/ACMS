# ACMS Stage 23.18 — وضعیت آمادگی Staging (گزارش صادقانه)

مبنا: Stage 23.17. تاریخ اجرا: 2026-11-16. محیط اجرا: sandbox بدون دسترسی شبکه.
Stage 23.15 و 23.16 و 23.17 دست‌نخورده‌اند؛ این نسخه یک Working Copy مستقل است. هیچ اتصال/Migration/استقرار Production انجام نشد و هیچ Secret ثبت نشد.

## نتیجهٔ کلی: **BLOCKED — آمادهٔ Staging اعلام نمی‌شود**
محیط اجرا شبکه ندارد (`Could not resolve host: registry.npmjs.org`)، PostgreSQL و ClamAV نصب نیستند و نصب هم ممکن نیست (`apt-get`: بسته یافت نشد). بنابراین هر بخشی که به این زیرساخت‌ها نیاز دارد BLOCKED است، نه PASS. هیچ تست شبیه‌سازی‌شده‌ای به‌جای تست واقعی PostgreSQL گزارش نشده است.

## وضعیت هر بخش
| # | بخش | وضعیت | توضیح |
|---|---|---|---|
| 1 | Node/npm | PASS (محدود) | Node v22.23.4، npm 10.9.9؛ با `engines: >=20.6.0` سازگار |
| 1 | نصب وابستگی، package-lock.json | **BLOCKED** | نبود شبکه. lockfile حدسی/دستی ساخته نشد |
| 1 | npm audit | **BLOCKED** | نیازمند registry |
| 1 | TypeScript / Build / Lint | **BLOCKED** | بدون node_modules (next, react, prisma, @types/node) خروجی tsc بی‌معناست (۵۵۶۴ خطا، تقریباً همه TS7026/TS2591/TS2307 ناشی از نبود وابستگی) — به‌عنوان FAIL کد یا PASS ثبت نمی‌شود |
| 2 | PostgreSQL، Baseline، Migration | **BLOCKED** | PostgreSQL موجود نیست؛ `prisma/migrations` وجود ندارد و Migration حدسی ساخته نشد. تطابق schema (۵۱ مدل) از طریق `final-readiness` تأیید شد (PASS، فقط ایستا) |
| 3 | انتقال SQLite→PostgreSQL | **BLOCKED** | نیاز به PG واقعی؛ فقط تست‌های واحد منطق ترتیب/guard اجرا شدند |
| 4 | ClamAV، EICAR | **BLOCKED** | clamd نیست. تست‌های واحد health/fail-closed (منطق خالص) PASS؛ اسکن واقعی انجام نشد |
| 4 | SSRF/DNS rebinding/redirect/IPv6 | PASS (واحد) | `ssrf-core` ۴/۴ — فقط منطق خالص، نه شبکهٔ واقعی |
| 5 | هم‌زمانی Audit چند process/connection | **BLOCKED** | نیاز به PG؛ تست `audit-chain-concurrency` (۴/۴) هم‌زمانی واقعی PG نیست |
| 5 | دسترسی متقاطع شعب | PASS (واحد) | `family-access` ۶/۶؛ بدون دیتابیس واقعی |
| 6 | Backup/Restore رمزگذاری‌شده | **BLOCKED** | نیاز به PG؛ `backup-stream` ۳/۳ و `backup-restore` در سوئیت (منطق) PASS |
| 7 | Unit/Integration | PASS با ۵ skip | `npm test`: ۳۵۸ تست، ۳۵۳ پاس، ۰ شکست، ۵ skip (sharp نصب نیست — تست واقعی decode تصویر اجرا نشد) |
| 7 | test:infra (۹ فایل .mjs + ۵ فایل ts) | PASS | همه سبز |
| 7 | readiness | PASS با ۳ هشدار | ۰ خطا؛ هشدارها: نبود lockfile، نبود migration history، نبود node_modules |

## تغییرات واقعی این Stage (سه شکست واقعی که در سوئیت کامل پیدا و رفع شد)
Stage 23.17 با `npm test` کامل ۳ شکست داشت (۳۵۸ تست: ۳۵۰ پاس، ۳ شکست، ۵ skip):
1. `lib/document-review-core.ts` — `normalizeReviewNote`: نویسهٔ کنترلی انتهایی به فاصله تبدیل می‌شد و پس از `trim` باقی می‌ماند (`'abc '`). ترتیب به replace → trim → slice(500) → trim اصلاح شد (باگ واقعی نرمال‌سازی).
2. `lib/i18n/dict-messages.ts` — چهار پیام کاربرمحور (`کلید درخواست قبلاً…`، `پروندهٔ مرتبط یافت نشد…`، پیام بدافزار، پیام ناتمام‌ماندن اسکن) ترجمهٔ en/ps نداشتند؛ اضافه شد. **ترجمهٔ پشتو پیش‌نویس است و باید گویشور بومی بازبینی کند.**
3. `tests/signup-track.test.ts` — تست ایستا هنوز الگوی قدیمی `audit(a.id,…)` و `['CLEAN','NOT_SCANNED'].includes` را می‌خواست، در حالی که کد در 23.17 عمداً به `writeAuditTx` داخل تراکنش، `lockApplicantReview` و `canApproveScannedFile` (fail-closed در Production) تغییر کرده بود. تست با رفتار فعلی هم‌خوان شد؛ تأیید در کد (`upload-policy-core.ts`) که Production فقط `CLEAN` را می‌پذیرد.

هیچ وابستگی ارتقا نیافت. فایل‌های تغییرکرده: `lib/document-review-core.ts`، `lib/i18n/dict-messages.ts`، `tests/signup-track.test.ts`. فایل‌های افزوده: این گزارش و `docs/evidence-23.18/*` (لاگ‌های خام، بدون Secret).

## دستورات اجراشده
- `node --test tests/{db-production-guard,production-env,pg-infra,lockfile-bootstrap,migration-safety,portable-postgres,backup-stream,audit-rechain-guard,clamd-health}.test.mjs` ← ۴+۱۹+۷+۱۹+۱۱+۱۷+۳+۲+۲ همه پاس
- `node --experimental-strip-types --test tests/{family-access,audit-chain-concurrency,ssrf-core,upload-security-core,media-image-core}.test.ts` ← همه پاس
- `npm test` ← قبل: 350 pass / 3 fail / 5 skip؛ بعد: 353 pass / 0 fail / 5 skip
- `node scripts/final-readiness.mjs` ← 0 error، 3 warning
- `tsc --noEmit` (tsc سراسری 6.0.3، نه 5.x پروژه) ← نامعتبر؛ فقط به‌عنوان شواهد BLOCKED
- `npm ping` / `npm view` / `curl registry` ← شکست DNS؛ `apt-get download postgresql` ← بسته یافت نشد

## موارد باز و ریسک‌ها (همه مسدودکنندهٔ Staging)
1. تولید و بازبینی `package-lock.json` با `npm install` در محیط دارای شبکه، سپس `npm ci` و `npm audit`.
2. `npm run build`، `tsc` پروژه (TypeScript ^5.6.3) و `npm run lint` با وابستگی‌های واقعی.
3. PostgreSQL آزمایشی خالی: `db:validate:pg`، `db:baseline:pg`، تولید Migration با Prisma CLI، `migrate deploy`، بررسی FK/index/constraint.
4. انتقال SQLite→PG با داده نمونه، شمارش ردیف، rollback و تکرارپذیری (`db:compare:pg`).
5. ClamAV واقعی با فایل سالم و EICAR؛ تست SSRF/DNS rebinding روی شبکهٔ واقعی.
6. هم‌زمانی Audit با چند process و connection واقعی PostgreSQL (advisory lock تاکنون فقط ایستا/منطقی تأیید شده).
7. Backup رمزگذاری‌شده → تشخیص دست‌کاری → Restore به DB جدا و مقایسه (`backup:pg`, `backup:restore:pg`, `backup:verify:pg`).
8. نصب `sharp` و اجرای ۵ تست skip‌شدهٔ بازکدگذاری تصویر.
9. بازبینی بومی ترجمهٔ پشتو؛ ارزیابی امنیتی مستقل پیش از داده واقعی شهروندان.

Production: ممنوع تا تأیید صریح مالک پروژه و رفع همهٔ موارد بالا.
