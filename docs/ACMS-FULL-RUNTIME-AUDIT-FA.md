# ACMS — گزارش ممیزی کامل Runtime (Backend → Web → Android)

- **تاریخ ممیزی:** ۲۰۲۶-۱۲-۱۱
- **نوع:** Audit و Runtime Verification فقط — هیچ کد برنامه، Schema یا دیتابیس تولیدی تغییر نکرد؛ هیچ commit/push/deploy انجام نشد؛ تغییرات uncommitted موجود حفظ شدند.
- **ترتیب اجرا:** Phase 1 Backend، Phase 2 Web، Phase 3 Android، Phase 4 Cross-Platform، Phase 5 همین گزارش.
- **مخزن Web/Backend:** `C:\Users\PC\Desktop\New folder\ACMS-STAGE64.28` (branch `master`، HEAD ‏`f73494f`)
- **مخزن Android اعلام‌شده:** `C:\Users\PC\Desktop\New folder\New folder (7)\android-app`
  - ریشه واقعی Git آن مخزن `C:\Users\PC\Desktop\New folder\New folder (7)` است (branch `main`، فقط ۱ commit ‏`437d222` — همان commit نخست مخزن Web). یعنی یک کپی کامل و منشعب (fork) از کل پروژه است، نه یک ریپوی مستقلِ صرفاً Android.
  - درون مخزن Web هم یک کپی `android-app/` وجود دارد که جلوتر/سالم‌تر است (پایین ببینید). **این دو کپی Android با هم diverge شده‌اند و باید یکی canonical شود.**

### طبقه‌بندی‌های استفاده‌شده
`IMPLEMENTED AND VERIFIED` · `IMPLEMENTED BUT NOT VERIFIED` · `PARTIALLY IMPLEMENTED` · `NOT IMPLEMENTED` · `BLOCKED BY EXTERNAL SERVICE` · `REQUIRES AUTHORIZATION OR CONFIGURATION`

---

## 1. Backend — معماری و نتایج Runtime

### 1.1 وضعیت Git (Web)
- `git status --short`: **۳۶ entry** (تغییرات modified روی ‏`app/api/auth/register`، `app/api/staff/review/*`، `lib/forms.ts`، `lib/biometric-access-core.ts`، `prisma/schema.postgres.prisma` و `schema.sqlite-source.prisma`، چند تست و android-app داخلی؛ فایل‌های untracked شامل `components/super/FaceReviewPanel.tsx`، `tests/human-referral-workflow.test.ts`، `tests/mobile-security-routes.test.ts` و چند سند audit قبلی).
- هیچ‌یک در این ممیزی دست‌کاری نشد (بدون reset/clean/stash/checkout).

### 1.2 Stack
Next.js 15.5.29 + React 18.3.1 + Prisma 5.22.0 + TypeScript 5.6.3، ‏Node ‏22.16.0 / npm 10.9.2 (engines ‏>=20.9.0). ‏`output: 'standalone'` در `next.config.mjs` (به‌جز build کلادفلر).

### 1.3 معماری Backend (شواهد کد)
- **156 فایل `app/api/**/route.ts`** (موجودی کامل در پیوست).
- **Auth/Session (`lib/auth.ts`):** JWT ‏HS256 کوکی `acms_session` (۸ ساعت، HttpOnly، SameSite=Lax) با `sessionVersion`؛ نقش/فعال‌بودن کاربر در هر درخواست از دیتابیس خوانده می‌شود (تغییر نقش/رمز فوراً اثر می‌کند). کانال موبایل جدا: Bearer فقط با هدر `x-acms-channel: mobile` و فقط برای `CITIZEN`؛ fallback از Bearer نامعتبر به کوکی وجود ندارد.
- **RBAC (`lib/rbac-core.ts` + `lib/guard.ts`):** ۱۳ نقش (`SUPER_ADMIN` تا `CITIZEN` + نقش‌های تخصصی بخش) و ۳۶ permission. ‏`actor()` مجوز را server-side و تازه از DB می‌خواند؛ کاربر با رمز موقت (`tempPasswordStatus`) از عملیات مدیریتی قفل است. Scope ‏`GLOBAL/BRANCH/DEPARTMENT/NONE` بر اساس `consulateId` و `department` — جداسازی سازمان/کنسولگری پیاده شده است.
- **میان‌افزار (`middleware.ts`):** رد Origin بیگانه/‏`Sec-Fetch-Site: cross-site` برای APIهای تغییردهنده (معافیت cron با Bearer)، هدرهای امنیتی، CSP مبتنی بر nonce (پیش‌فرض Report-Only؛ اجباری فقط با `CSP_ENFORCE=1`)، redirectهای SEO از DB، ‏`X-Robots-Tag: noindex` برای مسیرهای خصوصی.
- **Audit (`lib/audit-chain.ts`):** زنجیره هش SHA-256 روی `AuditLog` با لنگر فایل (`storage/audit/head-anchor.json`)؛ ویرایش/حذف ردیف میانی قابل تشخیص است. تست‌های زنجیره در suite پاس‌اند.
- **رمزنگاری فیلد (`lib/field-crypto.ts`):** AES-256-GCM + ‏blind index ‏HMAC برای شماره اسناد هویتی با کلیدهای `ID_ENC_KEY`/`ID_HASH_KEY` (حلقه کلید چرخشی پشتیبانی می‌شود).
- **خدمات/پرونده:** کاتالوگ خدمات DB-driven ‏(`/api/services` + مدیریت در `/api/admin/[res]`)، گردش‌کار قابل‌تعریف (`WorkflowDefinition/Version/Step/Instance`)، تخصیص (`RequestAssignment`)، SLA (`SlaEvent/Extension`)، ارجاع انسانی/بازبینی (`app/api/staff/review/*` و تست untracked مربوطه پاس است).
- **بیومتریک:** چهره (challenge/step/verify + defer)، WebAuthn/passkey، MFA/TOTP، دستگاه‌های بیومتریک؛ پیاده‌سازی موجود است (بخش زیادی تست‌پاس). فعال‌بودن اجباری احراز صوتی/تصویری در محیط فعلی: `REQUIRE_AV=0`.
- **وقت‌دهی:** ‏`AppointmentSlot/Appointment` + منابع، تعطیلات و تقویم (موتورهای `lib/appointment-*-core.ts`)؛ APIهای `slots/recommend` و CRUD موجود و در Android هم مصرف می‌شوند.
- **اعلان/پیام‌رسانی:** ایمیل OTP (Resend)، روبیکا (`lib/notifications/rubika.ts` + scheduler هر ۱۵ ثانیه از طریق `instrumentation.ts`)، پیام‌های موبایل ‏`/api/mobile/messages`.
- **Jobs:** ‏scheduler داخلی نرخ ارز و پیام‌رسان در `instrumentation.ts`؛ routeهای cron: ‏`biometric-retention, exchange-rate, rubika, sla, sla-steps`. ‏**اما `CRON_SECRET` در `.env` موجود نیست** → احراز cron/health تفصیلی عملاً نیازمند پیکربندی است (بند 14).
- **نرخ ارز:** ‏`RATE_PROVIDER_FORMAT=tgju-html` از TGJU (بدون کلید سرویس خارجی).

### 1.4 Backend Runtime (سرور در حال اجرا)
- یک سرور Next از قبل روی **`:3001`** در حال اجرا بود (PID 16948، ‏`node_modules/next/dist/server/lib/start-server.js` از همین مخزن) — سرور دوم شروع نشد و پروسسی کشته نشد.
- در شروع ممیزی: `GET http://localhost:3001/` → **200**.
- در probing بعدی: همه مسیرها (`/api/health`, `/api/mobile/health`, `/api/services`, `/api/tariffs`, `/api/admin/me`, `/api/mobile/auth/me`, `/`) با timeout ‏۱۰ تا ۳۰ ثانیه بی‌پاسخ شدند (`curl http_code=000`، تجمع `CloseWait`). ‏`/api/health` ذاتاً سبک است (`SELECT 1` + چک پوشه‌ها در `app/api/health/route.ts`)، پس مشکل در سطح سرور (گیرکردن dev-server) است، نه endpoint.
- **نتیجه:** Backend در لحظه شروع بالا بوده ولی هنگام بررسی عمیق **unresponsive** شده است — `BLOCKED` برای تأیید زنده APIها. علت قطعی (compile گیرکرده/قفل DB) بدون لاگ سرور قابل اثبات نیست؛ پیشنهاد: لاگ dev-server بررسی و سرور یک‌بار تمیز restart شود (خارج از اجازه این ممیزی).

## 2. Database و Prisma

| مورد | نتیجه |
|---|---|
| Provider فعال فعلی | **SQLite** — `ACMS_DB_PROVIDER=sqlite` و `DATABASE_URL=file:...` در `.env` و `.env.local` |
| Schemaها | `prisma/schema.prisma` (sqlite)، `schema.postgres.prisma`، `schema.sqlite-source.prisma` — هر سه **۷۵ مدل** (parity عددی برابر، تست‌های `schema-parity-*` در suite پاس‌اند) |
| `npx prisma validate --schema prisma/schema.prisma` | ✅ valid (exit 0) |
| `npx prisma validate --schema prisma/schema.postgres.prisma` (بدون DIRECT_URL) | ❌ ‏P1012 Environment variable not found: `DIRECT_URL` |
| همان دستور با `DIRECT_URL` ست‌شده از `DATABASE_URL_UNPOOLED` موجود در `.env` | ✅ valid (exit 0) — اسکریپت `scripts/generate-prisma.mjs` هم `DIRECT_URL ||= DATABASE_URL` می‌کند |
| Preset Neon | `DATABASE_URL_UNPOOLED` و `NEON_BRANCH*` در `.env` هست؛ اتصال زنده PostgreSQL در این ممیزی **تست نشد** (برای عدم دست‌کاری داده تولیدی) |
| `prisma/dev.db` | موجود؛ ولی تست untracked ‏`mobile-security-routes` روی DB ایزوله ‏`test-mobile-security.db` با خطای «table `MobileSession` وجود ندارد» شکست خورد — یعنی روی آن فایل ایزوله `db push` نشده است (به‌دلیل منع تغییر Schema در این ممیزی اجرا نشد) |

- Provider اصلی طبق قاعده ممیزی از PostgreSQL تغییر داده نشد؛ صرفاً گزارش می‌شود که **runtime محلی فعلی SQLite است** و مسیر تولید طبق اسناد پروژه PostgreSQL است. پیش‌نیاز PostgreSQL پیش از استقرار: ست‌کردن `DIRECT_URL`.
- **طبقه‌بندی:** SQLite local = `IMPLEMENTED AND VERIFIED` (validate + تست‌ها)؛ PostgreSQL production = `IMPLEMENTED BUT NOT VERIFIED` (نیازمند DIRECT_URL و DB ایزوله staging).

## 3. API Route Inventory و سلامت

- **156 route** در `app/api/**`. دسته‌های اصلی: `auth/*` (login/register/OTP/face/WebAuthn/MFA/password-recovery/phone)، ‏`account/*` (خانواده، مدارک، بیومتریک، MFA)، ‏`admin/*` (finance, requests, workflows, tariffs, transfers, audit-verify, backup…), ‏`mobile/*` (auth کامل + devices + messages + health)، ‏`requests/*` و `passport/applications/*`، ‏`documents`، ‏`appointments/*`، ‏`pay/*` + `invoices`، ‏`cron/*` (۵ route)، ‏`staff/review/*`، ‏`v1/biometric/challenges/*`.
- سلامت زنده endpointها به‌علت hang سرور (:3001) قابل تأیید HTTP نبود (بند 1.4) — وضعیت آن‌ها بر اساس کد + تست‌های unit/contract است، نه probing موفق. این محدودیت صریحاً ثبت می‌شود.

## 4. Authentication و RBAC

- **Web:** کوکی JWT با `sessionVersion`؛ OTP ورود در وضعیت فعلی `OTP_LOGIN_MODE=required` و `EMAIL_OTP_ENABLED=true`؛ `MFA_STAFF_MODE=off` (**ریسک**: MFA کارکنان خاموش است)؛ ‏`DEMO_MODE=true`.
- **Mobile:** توکن Bearer چرخشی (access/refresh) در `MobileSession` + ثبت دستگاه؛ فقط شهروند (`CITIZEN`)؛ تست‌های `mobile-auth` در ‏`integration-staging` و تست‌های Android پاس‌اند ولی تست untracked سطح‌route ‏`tests/mobile-security-routes.test.ts` به‌علت نبود جدول در DB ایزوله **0/15** شکست خورد (بند 11).
- **RBAC:** اعمال permission در `lib/guard.ts` سرور و scope شعبه/بخش در `lib/routing-core.ts`/`rbac-core.ts`؛ تست‌های `rbac.test.ts` و `api-route-guards.test.ts` در suite پاس‌اند.
- **طبقه‌بندی:** Auth/RBAC = `IMPLEMENTED AND VERIFIED` (کد+تست)؛ MFA کارکنان و cron secret = `REQUIRES AUTHORIZATION OR CONFIGURATION`.

## 5. PaddleOCR و Tesseract — نتایج واقعی اجرا (۲۰۲۶-۱۲-۱۱)

> ادعای «PaddleOCR در محیط فعلی کار می‌کند» با اجرای تازه در همین shell **تأیید نشد**؛ نتایج زیر خروجی واقعی دستورات است. هیچ نصب/حذف/تنزل نسخه‌ای انجام نشد.

### 5.1 محیط
- تنها Python موجود: ‏`C:\Program Files\Python311\python.exe` (3.11.9). هیچ venvای در دو مخزن نیست.
- ‏pip: ‏`paddleocr 3.8.0`، ‏`paddlepaddle 3.3.1`، ‏`paddlex 3.8.0`، ‏`opencv-contrib-python 4.10`، ‏`Pillow 13.0.0` (‏`pytesseract` نصب نیست).
- Tesseract ‏5.4.0.20240606 در `C:\Program Files\Tesseract-OCR\tesseract.exe` موجود است ولی **روی PATH نیست** (`where tesseract` خالی). ‏tessdata پیش‌فرض فقط `eng, osd` دارد؛ پک‌های `fas, pus, ara, eng, osd` در `%LOCALAPPDATA%\Tesseract-OCR\tessdata` هستند و **فقط با ست‌کردن `TESSDATA_PREFIX` در دسترس‌اند** — این متغیر در هیچ `.env`ای نیست.

### 5.2 PaddleOCR
| تست | نتیجه واقعی |
|---|---|
| `from paddleocr import PaddleOCR` | ✅ import می‌شود (lazy) |
| `import paddle` | ❌ ‏`ImportError: DLL load failed while importing libpaddle` (وابستگی DLL ویندوزی مفقود/ناسازگار) |
| `PaddleOCR(lang='en')` | ❌ همان ImportError پس از ~۱۱ ثانیه |
| `PaddleOCR(use_textline_orientation=True, lang='fa', show_log=False)` (استایل provider در مخزن خارجی) | ❌ ‏`ValueError: Unknown argument: show_log` در paddleocr 3.8.0 — یعنی provider خارجی **علاوه بر DLL، با API نسخه نصب‌شده هم ناسازگار است** |
| `predict()` روی تصویر نمونه | ❌ نرسید (init شکست خورد) |

- در مخزن Web، ‏`lib/identity/ocr-adapters.ts`: کلاس `PaddleOcrAdapter.extract()` عمداً `throw new Error('PaddleOCR runtime unavailable in this environment')` می‌کند و `lib/identity/ocr.ts` بدون `ACMS_OCR_URL` مقدار `MANUAL_REQUIRED` برمی‌گرداند. پس **در Backend فعلی Web هیچ OCR خودکار فعالی وجود ندارد**.
- در مخزن خارجی، `lib/ocr/paddleocr-provider.ts` پیاده‌سازی واقعی (subprocess پایتون) دارد ولی روی همین ماشین init نمی‌شود.
- **طبقه‌بندی:** PaddleOCR (هر دو مخزن) = `BLOCKED BY EXTERNAL SERVICE` (DLL/libpaddle در ویندوز) + ناسازگاری پارامتر `show_log`. سازگاری Linux/VPS از روی ویندوز قابل تعمیم نیست و در این ممیزی تست نشد.

### 5.3 Tesseract
اجرای تازه با باینری ‏`C:\Program Files\Tesseract-OCR\tesseract.exe`:

| زبان/نمونه | پیکربندی | نتیجه | زمان |
|---|---|---|---|
| EN — نمونه ساخته‌شده با Pillow («Full Name: John Smith…») | ‏`-l eng` (پیش‌فرض) | ✅ متن کامل و دقیق | ~۰٫۸–۳ ثانیه |
| EN — ‏`amayesh_en_clean_00002` (SVG→PNG با sharp) | ‏`-l eng` | ✅ کامل و دقیق | — |
| FA — ‏`amayesh_fa_clean_00005` (ground-truth: مریم حسینی/حسن/…) | ‏`-l fas` + ‏`TESSDATA_PREFIX=LOCALAPPDATA` | ⚠️ نام‌ها دقیق («مریم حسینی»، «حسن»)، تاریخ‌ها ناقص/غلط (1362/01/08 ← «13/08») | ~۰٫۵ ثانیه |
| AR — ‏`amayesh_ar_clean_00006` | ‏`-l ara` + prefix | ⚠️ نام‌ها خوانا، ترتیب خطوط/اعداد به‌هم‌ریخته | ~۰٫۶ ثانیه |
| PS/FA/AR — نمونه Pillow دست‌ساز | ‏+ prefix | ⚠️ خروجی اسکریپت عربی برگشتی/گسسته (ساخت نمونه بدون shaping انجام شد)؛ اعداد لاتین خراب | ۰٫۴۵–۰٫۹ ثانیه |
| FA بدون prefix | ‏`-l fas` | ❌ ‏`Error opening data file …fas.traineddata` (فقط eng/osd پیش‌فرض) | — |
| PDF (`sample_en.pdf`) | مستقیم | ❌ ‏`Pdf reading is not supported`؛ ‏`pdftoppm` (poppler) روی PATH نیست | — |

- با گزارش قبلی مخزن خارجی (`docs/ACMS-REAL-OCR-IMPLEMENTATION-REPORT-FA.md`: بنچمارک ۵۰ سند مصنوعی، EN ‏CER=0، FA/PS/AR ضعیف) هم‌خوان است.
- **طبقه‌بندی:** Tesseract EN = `IMPLEMENTED AND VERIFIED` (مستقل از اپ)؛ FA/PS/AR = `PARTIALLY IMPLEMENTED` (فقط با `TESSDATA_PREFIX` + نیازمند تنظیم برچسب‌های فیلد)؛ ادغام در Backend = `NOT IMPLEMENTED` در مخزن Web (فقط در fork خارجی موجود است)؛ PDF = `BLOCKED BY EXTERNAL SERVICE` (poppler مفقود).

## 6. Document Storage

- مسیر اصلی: `lib/docs.ts` — ذخیره **AES-256-GCM** ‏(کلید از `DOC_ENC_KEY` با scrypt) در `storage/documents` خارج از `public`، نام فایل تصادفی ۳۲ hex، مود `0o600`، سقف ۵MB و sniff نوع واقعی فایل (PDF/JPEG/PNG).
- آنتی‌ویروس: `scan()` با ClamAV از طریق `CLAMD_HOST`؛ در وضعیت فعلی `CLAMD_HOST/CLAMD_PORT` در `.env` نیست → ‏`NOT_SCANNED` (در production طبق کد باید fail-closed شود؛ در dev عبور می‌کند).
- یک لایه S3 هم در `lib/storage.ts` هست و `ACMS_STORAGE_PROVIDER=s3` در `.env` ست شده (به‌همراه کلیدهای AWS) ولی مسیر آپلود مدارک از `lib/docs.ts` (لوکال) می‌گذرد — **دوگانگی پیکربندی** که باید شفاف شود. پوشه‌های `storage/documents|backups|objects|audit` موجودند. دسترسی‌پذیری واقعی S3 با آپلود آزمایشی تست نشد (جلوگیری از نوشتن در ذخیره خارجی).
- **طبقه‌بندی:** ذخیره رمزنگاری‌شده لوکال = `IMPLEMENTED AND VERIFIED` (کد+تست `upload-*`, `doc-access`)؛ S3 = `IMPLEMENTED BUT NOT VERIFIED`؛ ClamAV = `REQUIRES AUTHORIZATION OR CONFIGURATION`.

## 7. Finance و Payment

- مدل‌ها: ‏`Invoice`، ‏`Payment`، ‏`Tariff`، ‏`FxRate`، ‏`Transfer` + بانک (`Partner`). حالت فعلی: ‏`PAYMENT_MODE=manual` (رسید دستی با تصویر + شماره پیگیری + تاریخ + بانک در `/api/pay/manual`)؛ درگاه (`/api/pay` + `/api/pay/callback`) در کد هست ولی در این حالت فعال نیست.
- OCR رسید: `extractPaymentReceiptText()` بدون `ACMS_OCR_URL` → ‏`MANUAL_REQUIRED` (تأیید مالی دستی لازم است).
- مجوزهای مالی جدا هستند (`finance.view/approve`, `invoice.issue`؛ «مشاهده شماره مدرک انتقال» عمداً پیش‌فرض به FINANCE داده نشده). تست‌های `payment`, `stage38-finance-gate`, `manual-payment`, `finance` در suite پاس‌اند.
- جزئیات بانکی از env خوانده می‌شود (نام متغیرها در بند 14؛ مقادیر در گزارش نیامده‌اند).
- **طبقه‌بندی:** پرداخت دستی + فاکتور = `IMPLEMENTED AND VERIFIED` (تست)؛ درگاه آنلاین = `IMPLEMENTED BUT NOT VERIFIED` + `REQUIRES AUTHORIZATION OR CONFIGURATION` (merchant/config و تست callback روی سرور زنده ممکن نشد)؛ OCR رسید = `PARTIALLY IMPLEMENTED` (بدون OCR service = دستی).

## 8. Web Runtime و Frontend

- **صفحات (۲۳):** `/`, `/login`, `/register`, `/signup`, `/account`, `/dashboard`, `/dashboard/service/[code]`, `/dashboard/transfers`, `/documents/[requestId]`, `/exchange`, `/history`, `/messenger`, `/passport`, `/pay`, `/portal/my-applications`, `/super`, `/visa`, `/password-recovery`, `/email-verification`, `/change-password`, `/offline` + layouts نقش‌محور (`app/dashboard/layout.tsx` با `canOpen`، ‏`app/super/layout.tsx`، ‏`app/account/layout.tsx`).
- **مرور نقش‌ها:** `lib/role-home.ts` — شهروند→`/account`، ‏SUPER/IT→`/super`، ‏CONSULAR_ADMIN→`/dashboard`، ‏FINANCE→`/dashboard#payments`، ‏SUPPORT→`#complaints`، نقش‌های بخشی→`/dashboard/service/<code>`.
- **i18n/RTL:** ‏`LANGS=['fa','ps','en']` در `lib/i18n/config.ts`؛ ‏`app/layout.tsx` ‏`<html lang dir>` را از متای زبان می‌گیرد (fa/ps ‏RTL، ‏en ‏LTR). ممیزی `npm run i18n:audit` → ‏**۱۲۰۷ پیام بدون ترجمه** (رشته‌های hardcoded؛ exit 0).
- **اتصال API:** فرانت عمداً same-origin با مسیرهای نسبی `/api/...` کار می‌کند (نمونه‌ها: لاگین/OTP/face در `app/login`، ثبت درخواست + آپلود مدارک در `app/register` و `app/passport`، پرداخت در `app/pay`، داشبوردها در `app/dashboard` و `app/super`). هیچ hardcode هاست خارجی در Web نیست.
- **OCR autofill در UI:** جریان آپلود مدرک هویتی (`app/signup` → ‏`/api/account/identity-docs`) پاسخ OCR را مصرف می‌کند ولی چون Backend بدون `ACMS_OCR_URL` مقدار `MANUAL_REQUIRED` می‌دهد، autofill واقعی در محیط فعلی رخ نمی‌دهد (بند 5).
- **Build:** ‏`.next/BUILD_ID` وجود ندارد (فقط آرتیفکت dev). ‏`npm run build` اجرا نشد چون سرور dev روی همان `.next` در حال اجرا بود و طبق قواعد نباید سرور دوم/تداخل ایجاد می‌شد → `IMPLEMENTED BUT NOT VERIFIED`.
- **E2E مرورگری:** به‌علت hang سرور :3001 و نبود مرورگر خودکار در این اجرا، تست زنده صفحه‌به‌صفحه انجام نشد؛ وضعیت UI بر اساس کد + ‏tsc/tests است.
- **طبقه‌بندی:** Web UI/lib = `IMPLEMENTED AND VERIFIED` (کد/تست)؛ Runtime زنده و Build = `BLOCKED` (سرور) / `IMPLEMENTED BUT NOT VERIFIED`.

## 9. Android Runtime و Integration

دو کپی متفاوت وجود دارد؛ نتایج جدا گزارش می‌شود:

### 9.1 Android داخل مخزن Web (`ACMS-STAGE64.28/android-app`) — سالم
- Expo ~54 / RN 0.81.5 / React 19.1، ‏Expo Router (typedRoutes)، ‏`af.gov.acms.mobile`.
- صفحات: ‏`(tabs)`: home/services/cases/appointments/messages/payments/profile/information/profile-edit + ‏`login, welcome, face-verify, password-recovery, upload-document, index`.
- `npm run typecheck` → ✅ **0 خطا** (exit 0).
- `npm run test:all` → ✅ **213/213 پاس**.
- ذخیره امن توکن: `expo-secure-store` (`src/lib/security/tokenStore.ts`، ‏`WHEN_UNLOCKED_THIS_DEVICE_ONLY`) + ‏deviceId و قفل بیومتریک (`expo-local-authentication`).
- پیکربندی API: ‏`EXPO_PUBLIC_ACMS_API_URL` در `android-app/.env.local` هست ولی **`http://localhost:3000`** است، درحالی‌که سرور فعلی روی **3001** است و `origin.ts` در ‏`__DEV__` فقط localhost/127.0.0.1 با http را می‌پذیرد → برای تست روی امولاتور/دستگاه باید URL درست (و برای Android emulator معادل `10.0.2.2` که فعلاً در guard مجاز نیست) تنظیم شود.
- Environment report (`npm run report:android:environment`): ‏Node/npm و Java هست؛ **adb، sdkmanager و EAS CLI موجود نیستند**؛ ‏`ANDROID_HOME` ست است ولی پوشه SDK در مسیرش یافت نشد → **هیچ تأیید روی دستگاه/امولاتور انجام نشد** (و ادعا هم نمی‌شود).

### 9.2 Android خارجی (`New folder (7)/android-app`) — fork شکسته/قدیمی‌تر
- صفحات کمتر است: فاقد `information`, `profile-edit`, `face-verify`, `password-recovery` نسبت به کپی داخلی.
- **هیچ فایل `.env`ای در `android-app` خارجی نیست** → ‏`EXPO_PUBLIC_ACMS_API_URL` تعریف نشده و `assertApiOrigin()` در اولین فراخوانی API خطا می‌دهد.
- `npm run typecheck` → ❌ **۶۵ خطا** (۵۸ تا TS2769 در `src/ui/*` و صفحات tabs، + ‏TS2724 ‏`NormalizedApiError` یافت نشد، TS2322/TS2558/TS7006).
- `npm run test:all` → ‏**200/202 پاس، ۲ fail** ‏(`mobile-security-api-contract`: مسیر فایل Backend را نسبت به `android-app/app/api/...` می‌خواند و ENOENT می‌خورد؛ در کپی داخلی این تست درست resolve می‌شود).
- این fork همچنین آزمایش‌های OCR واقعی (`lib/ocr/*` در ریشه خودش، benchmarks) را دارد که در مخزن Web نیست — ارزش آن در همان آزمایش‌هاست، نه در اپ موبایل.

### 9.3 نتیجه Android
- کپی داخلی = `IMPLEMENTED AND VERIFIED` (نوع/تست) ولی `REQUIRES CONFIGURATION` برای URL واقعی و فاقد تأیید دستگاه.
- کپی خارجی = `PARTIALLY IMPLEMENTED` / `BLOCKED` (typecheck قرمز، env مفقود).
- **توصیه صریح:** کپی داخلی canonical شود؛ fork خارجی فقط برای برداشت انتخابی OCR نگه داشته شود — ادامه توسعه هم‌زمان روی دو کپی ممنوع/پرریسک است.

## 10. سازگاری Cross-Platform (API Matrix)

Backend قرارداد واحد است: Web same-origin ‏`/api/...`، ‏Android از `EXPO_PUBLIC_ACMS_API_URL` + مسیرهای origin-relative (با `safeApiPath` در `apiPathGuard`). مسیرهای مصرفی Android همگی در Backend موجودند:

| قابلیت | Backend | Web | Android (داخلی) | Android (خارجی) | احراز/مجوز | وضعیت |
|---|---|---|---|---|---|---|
| کاتالوگ خدمات | ✅ ‏`/api/services`, `/api/tariffs` | ✅ | ✅ `/api/services` | ✅ | عمومی (مشاهده) | IMPLEMENTED AND VERIFIED |
| ساخت پرونده/درخواست | ✅ ‏`/api/requests`, `/api/passport/applications`, `Idempotency-Key` | ✅ (register/passport/visa) | ✅ ‏`POST /api/requests` | ✅ | citizen bearer/cookie | IMPLEMENTED AND VERIFIED (تست قرارداد) |
| لیست/پیگیری پرونده شهروند | ✅ ‏`/api/my/applications`, `/api/requests/progress`, `/api/track` | ✅ portal/account | ✅ | ✅ | citizen + مالکیت | IMPLEMENTED AND VERIFIED |
| آپلود مدرک | ✅ ‏`/api/documents` (AES-GCM، ۵MB) | ✅ | ✅ ‏multipart ۴۵s | ✅ | مالک پرونده | IMPLEMENTED AND VERIFIED |
| OCR مدرک/رسید | ⚠️ بدون `ACMS_OCR_URL` ‏`MANUAL_REQUIRED` | ⚠️ مصرف‌کننده آماده | ⚠️ نمایش نتیجه آماده | ⚠️ (نسخه آزمایشی محلی در fork) | — | PARTIALLY IMPLEMENTED / BLOCKED |
| فاکتور | ✅ ‏`/api/invoices` | ✅ ‏`/pay` | ✅ | ✅ | citizen مالک | IMPLEMENTED AND VERIFIED |
| پرداخت دستی (رسید) | ✅ ‏`/api/pay/manual` | ✅ | ✅ | ✅ | finance تأیید | IMPLEMENTED AND VERIFIED |
| درگاه آنلاین | ✅ کد (`/api/pay`, callback) | ✅ UI | ✅ start | ✅ start | config درگاه | IMPLEMENTED BUT NOT VERIFIED |
| بررسی انسانی/ارجاع | ✅ ‏`/api/staff/review/*`, identity-review | ✅ داشبورد + FaceReviewPanel (untracked) | ⚠️ محدود (مشاهده وضعیت) | ⚠️ | `case.review` | IMPLEMENTED AND VERIFIED (تست human-referral ۱۵/۱۵) |
| تخصیص پرونده (specialist) | ✅ ‏`admin/requests/[id]/assign`, approvals | ✅ | ❌ نقش staff در موبایل نیست | ❌ | `case.assign` | Backend/Web VERIFIED، Android N/A |
| اصلاح پرونده (NEEDS_CORRECTION) | ✅ | ✅ | ✅ مشاهده + پیام | ✅ | citizen | IMPLEMENTED AND VERIFIED |
| وقت‌دهی | ✅ slots/recommend/CRUD + منابع/تعطیلات | ✅ | ✅ book/cancel/reschedule | ✅ | citizen + `EXPO_PUBLIC_ACMS_CONSULATE_ID` در Android خارجی لازم است | IMPLEMENTED AND VERIFIED (داخلی) |
| پیام/اعلان | ✅ ‏`/api/mobile/messages`، ایمیل، روبیکا | ✅ | ✅ messages tab | ✅ | citizen | IMPLEMENTED AND VERIFIED |
| همگام‌سازی وضعیت پرونده | ✅ یک منبع حقیقت DB + رویدادها | ✅ | ✅ progress/my-apps | ✅ | — | IMPLEMENTED AND VERIFIED (به‌جز runtime زنده hang) |
| Auth موبایل/دستگاه | ✅ ‏`/api/mobile/auth/*`, devices | — (Web جداست) | ✅ | ⚠️ env ندارد | Bearer + device | داخلی VERIFIED، خارجی BLOCKED |

## 11. تست‌های اجراشده و نتایج دقیق

| دستور | نتیجه واقعی |
|---|---|
| `npx tsc --noEmit` (Web) | ✅ exit 0، بدون خطا |
| `npx prisma validate` (sqlite) | ✅ valid |
| `npx prisma validate` (postgres، با DIRECT_URL) | ✅ valid؛ بدون DIRECT_URL ❌ P1012 |
| `npm run lint` (کامل) | ⛔ timeout ‏>۱۰ دقیقه — ESLint پوشه‌های `node_modules.bak/**` و `android-app/node_modules` را اسکن می‌کند (ignores فقط `node_modules/**` ریشه است). partial output فقط هشدارهای همان bak بود |
| `npx eslint lib app/api middleware.ts` (scoped) | ✅ exit 0 |
| `npm test` (Web، ‏~۱۰۰ فایل تست) | ✅ **1006 pass / 1 skip / 1007** در ۵۹٫۶ ثانیه (skip: تست تولید PDF با باینری POSIX روی ویندوز) |
| `npm run test:infra` | ✅ همه سگمنت‌ها پاس (110 + 18 + 2 + 5) |
| `npm run test:core-engines` | ✅ 55/55 |
| `npx tsx --test tests/human-referral-workflow.test.ts` (untracked) | ✅ 15/15 |
| `npx tsx --test tests/mobile-security-routes.test.ts` (untracked) | ❌ **0/15** — `MobileSession` table در `test-mobile-security.db` وجود ندارد (DB ایزوله push نشده) |
| `npm run i18n:audit` | ✅ exit 0؛ ۱۲۰۷ پیام بدون ترجمه |
| Android داخلی: `typecheck` + `test:all` | ✅ 0 خطا؛ **213/213** |
| Android خارجی: `typecheck` | ❌ **65 خطا** (TS2769×58 و…) |
| Android خارجی: `test:all` | ⚠️ **200/202** (۲ fail مسیر فایل در contract تست موبایل) |
| `npm run test:stage62:integration` | ⛔ اجرا نشد — نیازمند Backend در حال اجرا با `STAGE62_TEST_BASE_URL` + DB ایزوله `stage62` (و سرور hang بود) |
| `npm run test:smoke` | ⛔ اجرا نشد (وابسته به سرور زنده) |
| `npm run build` | ⛔ اجرا نشد (تداخل با dev-server روی `.next`) |

## 12. Build و Startup

- Startup موجود: dev-server روی :3001 از قبل بالا بود (بند 1.4)؛ پس از مدتی hang شد. Startup جدید ساخته نشد تا از duplicate server جلوگیری شود.
- Production buildی در این محیط تأیید نشد (BUILD_ID نیست). مسیر build موجود است (`scripts/build-acms.mjs` + prebuild ‏face-assets) ولی باید با سرور متوقف تست شود.

## 13. Errors و Warnings

1. **سرور :3001 hang** — همه endpointها timeout (بند 1.4).
2. **Lint کامل timeout** به‌علت اسکن `node_modules.bak` (بند 11).
3. **PaddleOCR**: ‏DLL ‏`libpaddle` + پارامتر `show_log` (بند 5.2).
4. **Tesseract**: روی PATH نیست؛ fa/ps/ar فقط با `TESSDATA_PREFIX`؛ PDF بدون poppler ناممکن (بند 5.3).
5. **Android خارجی**: ۶۵ خطای TS + env مفقود (بند 9.2).
6. **Android داخلی**: ‏`EXPO_PUBLIC_ACMS_API_URL=http://localhost:3000` در برابر سرور :3001.
7. **تست untracked موبایل**: DB ایزوله بدون جدول (بند 11).
8. **i18n**: ۱۲۰۷ رشته بدون ترجمه.
9. اخطارهای پراکنده ESLint در bak (ربطی به کد اپ ندارد).

## 14. متغیرهای محیطی مفقود / سرویس خارجی

نام‌ها فقط (مقادیر هیچ‌جا چاپ نشده‌اند):

- در `.env.example` هست ولی در `.env` فعلی نیست: ‏`DIRECT_URL`, `CRON_SECRET`, `BACKUP_ENC_KEY`, `CLAMD_HOST`, `CLAMD_PORT`, `ID_ENC_KEY_PREV` (چرخش کلید)، `ACMS_ALLOW_LEGACY_ANON_PAYMENT`.
- برای OCR خودکار: ‏`ACMS_OCR_URL`/`ACMS_OCR_TOKEN` در هیچ `.env`ای نیست.
- برای Tesseract محلی (fork خارجی): ‏`TESSDATA_PREFIX` (+ مسیر باینری) ست نشده.
- برای Android خارجی: ‏`EXPO_PUBLIC_ACMS_API_URL` (و برای نوبت در آن fork: ‏`EXPO_PUBLIC_ACMS_CONSULATE_ID`) موجود نیست.
- سرویس‌های خارجی لازمِ تأییدنشده: ‏PostgreSQL/Neon تولید، S3، ClamAV، درگاه پرداخت، SMTP ‏(Resend کلیدش هست ولی ارسال زنده تست نشد).

## 15. Security Concerns

1. ‏`MFA_STAFF_MODE=off` — MFA کارکنان خاموش (پرریسک برای نقش‌های مالی/مدیر). `DEMO_MODE=true` و `REQUIRE_AV=0` نیز باید فقط dev باشند.
2. CSP در حالت Report-Only است مگر `CSP_ENFORCE=1` صریحاً ست شود (در `.env` دیده نشد).
3. نبود `CLAMD_HOST` در dev → مدارک بدون اسکن آنتی‌ویروس ذخیره می‌شوند (`NOT_SCANNED`)؛ در production کد guard دارد ولی باید با پیکربندی واقعی اثبات شود.
4. نبود `CRON_SECRET` → مسیرهای cron/health تفصیلی یا قفل‌اند یا ناامن اگر در استقرار اشتباه پر شود؛ باید ست و چرخانده شود.
5. دوگانگی استوریج (S3 در env در برابر لوکال در مسیر مدارک) ریسک نشت/عدم‌پشتیبان‌گیری دارد؛ یک منبع حقیقت انتخاب شود.
6. پوشه‌های `node_modules.bak/` و `node_modules.locked/` در ریشه مخزن‌اند (bloat + اسکن اشتباه lint؛ احتمال کپی‌شدن secret محیطی در بکاپ‌ها باید بررسی شود — در این ممیزی محتوای آن‌ها خوانده نشد).
7. نقاط قوت قابل ذکر: رمزنگاری AES-GCM مدارک و فیلدها، blind index، زنجیره هش Audit، CSRF origin guard، rate-limit و تست‌های امنیتی پاس.

## 16. ترتیب پیشنهادی پیاده‌سازی (پس از تأیید شما)

1. **تثبیت مخزن‌ها:** کپی داخلی Android را canonical کنید؛ fork خارجی را archive و فقط `lib/ocr` + benchmarks آن را انتخابی به مخزن اصلی بیاورید. commit کردن تغییرات فعلی (۳۶ entry وب + ۵۸ entry خارجی) پس از بازبینی شما.
2. **رفع hang سرور dev** و گرفتن لاگ startup؛ سپس اجرای `test:smoke` و در صورت امکان `stage62` روی DB ایزوله.
3. **Lint:** افزودن `node_modules.bak/**` و خروجی‌های مشابه به ignores ESLint (تغییر کد فقط پس از تأیید — در این ممیزی انجام نشد).
4. **پیکربندی محیط:** ست‌کردن `DIRECT_URL`, `CRON_SECRET`, `BACKUP_ENC_KEY`, `CLAMD_HOST/PORT`؛ روشن‌کردن `MFA_STAFF_MODE`؛ خاموش‌کردن `DEMO_MODE`.
5. **OCR تصمیم معماری:** یا (الف) سرویس خارجی `ACMS_OCR_URL` با توکن، یا (ب) ادغام providerهای Tesseract از fork با `TESSDATA_PREFIX` رسمی + قبول دستی FA/PS/AR، یا (ج) PaddleOCR رویLinux/WSL2 (نه ویندوز فعلی) با اصلاح پارامترها. PDF نیازمند poppler (`pdftoppm`) است.
6. **Android:** اصلاح `EXPO_PUBLIC_ACMS_API_URL` (پورت درست/HTTPS)، افزودن میزبان امولاتور به guard در صورت نیاز dev، نصب SDK/EAS برای تأیید دستگاهی.
7. **Build تولیدی:** توقف dev-server، اجرای `npm run build` و smoke روی خروجی standalone و PostgreSQL staging با `DIRECT_URL`.

---

### پیوست A — موجودی API (156 route)
`account/biometric, account/family/[id]/*, account/household, account/identity-docs, account/mfa/disable, account/password, account, account/webauthn/remove, admin/[res], admin/appointments*, admin/appointment-slots, admin/attendance, admin/audit-verify, admin/auth-config, admin/backup, admin/biometric-devices, admin/biometric-evidence, admin/branches, admin/doc-access*, admin/exchange-rate, admin/face, admin/family-verification*, admin/finance/case, admin/finance/reconcile, admin/health, admin/history, admin/holidays*, admin/identity-docs*, admin/integrations*, admin/me, admin/media, admin/message, admin/notification-routing, admin/reports, admin/requests/*, admin/rubika, admin/security, admin/seo, admin/sla/*, admin/staff-activity, admin/tariffs, admin/theme, admin/tickets*, admin/transfers*, admin/user-access*, admin/workflows*, announcements, appointments*, attendance, auth/* (18 route), complaints, cron/* (5), device/events, documents*, face/photo/[userId], gate/check, health, invoices, media/[id], messenger/link, mobile/* (auth کامل، devices، messages، health), my/applications, passport/applications*, pay*, rate, requests/*, seo/redirect, services, staff/review*, tariffs, theme, track, transfers, v1/biometric/challenges*, verify`

### پیوست B — دستوراتی که عمداً اجرا نشدند و چرا
- `db:push` روی `test-mobile-security.db` / DB ‏stage62: منع تغییر Schema در این ممیزی.
- تست روی PostgreSQL تولیدی با داده واقعی: ممنوع (فقط ایزوله مجاز است).
- `npm run build` و startup دوم: تداخل `.next` و منع duplicate server.
- تست دستگاه Android: SDK/adb/EAS موجود نیست.
