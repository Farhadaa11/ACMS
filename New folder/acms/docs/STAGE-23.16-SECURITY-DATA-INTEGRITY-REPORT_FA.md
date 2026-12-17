# ACMS Stage 23.16 — گزارش اصلاحات امنیت، یکپارچگی داده و اعتبارسنجی PostgreSQL

تاریخ: 2026-11-16  
مبنای تغییر: `ACMS-stage23.15-portable-postgresql.zip`  
وضعیت: نسخهٔ توسعه‌ای برای بازبینی مستقل؛ **غیرقابل استقرار در Production**

## دامنه و اصل ایمنی

این مرحله فقط اصلاح امنیت، صحت داده و ابزارهای زیرساختی را شامل می‌شود؛ قابلیت تجاری جدیدی اضافه نشده است. همهٔ تغییرات روی کپی توسعه‌ای Stage 23.15 اعمال شده‌اند. هیچ اتصال به دیتابیس واقعی، هیچ Migration، هیچ Backup از Production و هیچ تغییری روی دادهٔ Production انجام نشده است.

در ZIP ورودی، `prisma/migrations` و `migration.sql` وجود نداشت. Prisma CLI، `node_modules`، `package-lock.json` و ابزارهای PostgreSQL نیز در محیط حاضر موجود نبودند. تلاش نصب وابستگی‌ها در مهلت محیط به پایان نرسید؛ بنابراین baseline واقعی و آزمون PostgreSQL واقعی ساخته یا ادعا نشده‌اند.

## اصلاحات کد

### 1. دسترسی بین شعب به مدارک هویتی و اعضای خانواده

- صف بررسی مدارک هویتی شهروندان دیگر همهٔ کاربران را بدون فیلتر شعبه برنمی‌گرداند.
- صف بررسی اعضای خانواده، جزئیات مدرک، endpoint فایل مدرک و endpoint عکس بیومتریک همگی کنترل دامنهٔ شعبه/بخش را اعمال می‌کنند.
- شواهد بیومتریک مرتبط با عضو خانواده یا شهروند نیز به همین قاعده محدود شده‌اند.
- در مدل فعلی، `FamilyMember` فیلد اختصاصی شعبه ندارد. تا زمان طراحی Migration معتبر برای انتساب ثابت شعبه، دامنهٔ دسترسی محافظه‌کارانه از تاریخچهٔ کامل درخواست‌های سرپرست مشتق می‌شود: همهٔ درخواست‌ها باید در همان شعبه (و برای نقش بخشی، همان بخش) باشند. سابقهٔ چندشعبه‌ای یا بدون تخصیص، برای کارمند شعبه fail-closed است و فقط مدیر کل دسترسی سراسری دارد.
- هیچ رابطه یا داده‌ای در Prisma schema تغییر نکرده است؛ برای جلوگیری از ایجاد Migration حدسی، انتساب شعبهٔ جدید به مدل داده تحمیل نشده است.

### 2. اسکن آنتی‌ویروس در Production

- Production همیشه به اسکن ClamAV نیاز دارد؛ `REQUIRE_AV=0` نمی‌تواند این الزام را خاموش کند.
- تنظیمات Production بدون `REQUIRE_AV=1`، `CLAMD_HOST` معتبر و `CLAMD_PORT` معتبر رد می‌شود.
- نتیجهٔ `NOT_SCANNED`، `ERROR` یا `INFECTED` برای تأیید مدرک در Production پذیرفته نیست؛ فقط `CLEAN` قابل تأیید است.
- آپلود اسناد، عکس‌های بیومتریک و تصاویر رسانه‌ای همگی پیش از ذخیره‌سازی از اسکن عبور می‌کنند. خطای daemon یا نبود daemon در Production باعث رد آپلود می‌شود.

### 3. زنجیرهٔ Audit چندنمونه‌ای

- نوشتن ردیف Audit به helper واحد `appendAuditRow` منتقل شد.
- در PostgreSQL، `pg_advisory_xact_lock` درون همان تراکنش قبل از خواندن head زنجیره گرفته می‌شود؛ این قفل بین instanceها مشترک است.
- مسیرهای انتقال مالی که قبلاً مستقیم `auditLog.create` می‌کردند، اکنون از همان writer زنجیره‌ای استفاده می‌کنند.
- ردیف‌های قدیمی بدون hash در پاسخ بررسی زنجیره به‌عنوان `legacy` و `complete=false` گزارش می‌شوند؛ دیگر با خطای ساختگی `MISSING_HASH` زنجیرهٔ هش معتبر بعدی را متوقف نمی‌کنند.
- ابزار بازسازی زنجیره فقط برای دیتابیس disposable/staging، با توقف نوشتن، Backup تأییدشده، پذیرش صریح عدم پوشش تاریخی legacy و تأیید دقیق مقصد فراهم شده است: `scripts/backfill-audit-chain.ts`. این ابزار در این مرحله اجرا نشده است.
- head نهایی همچنان باید خارج از همان دیتابیس (مثلاً گزارش امضاشدهٔ دوره‌ای) نگهداری شود تا حذف انتهای زنجیره قابل تشخیص باشد.

### 4. Baseline و Migrationهای PostgreSQL

- هیچ `migration.sql` حدسی یا دست‌ساز اضافه نشده است.
- guardها همچنان Migration خالی، تاریخچهٔ ناشناخته/ناقص و تغییرات بالقوه مخرب را رد می‌کنند.
- ابزار انتقال داده اکنون قبل از کپی، وجود Migrationهای دقیقاً منطبق و کاملاً اعمال‌شده را بررسی می‌کند.
- چون Prisma CLI نصب نیست، Baseline با `prisma migrate diff` تولید نشده و هیچ Migration واقعی روی PostgreSQL اجرا نشده است. این مورد مسدودکننده باقی می‌ماند.

### 5. انتقال SQLite به PostgreSQL

- پیش‌خوانی SQLite در یک تراکنش snapshot نگه داشته می‌شود.
- تمام درج‌ها و اصلاح ارجاع خودی در یک تراکنش واحد PostgreSQL اجرا می‌شوند؛ شکست در هر مدل باید کل نوشتن مقصد را rollback کند.
- مقصد باید خالی باشد و جدول‌های آن دقیقاً با مدل‌های Prisma و `_prisma_migrations` هم‌خوانی داشته باشند.
- تمام Migrationهای موجود در سورس باید در مقصد با وضعیت موفق و بدون rollback ثبت شده باشند.
- پس از کپی، شمارش تمام مدل‌ها باید با snapshot مبدأ برابر باشد.
- این الگوریتم روی دیتابیس واقعی اجرا نشده است؛ تست آن در این محیط فقط unit/infrastructure است.

### 6. Backup و Restore PostgreSQL

- فرمان تولید Backup واقعی اضافه شد: `npm run backup:pg`.
- `pg_dump` در قالب custom اجرا می‌شود؛ خروجی ابتدا با `pg_restore --list` بررسی و سپس با AES-256-GCM و کلید مستقل رمزگذاری می‌شود.
- رمزگذاری و رمزگشایی فایل به‌صورت stream انجام می‌شود تا کل دیتابیس در حافظه بارگذاری نشود.
- فایل خروجی با مجوز `0600`، پوشه با مجوز `0700` و سیاست عدم overwrite ساخته می‌شود.
- Restore همچنان فقط به دیتابیس خالی و disposable، با تأیید دقیق مقصد، بدون `--clean` و با `--single-transaction` محدود است.
- پس از Restore تعداد رکوردهای مدل‌ها و وضعیت اعتبارسنجی Foreign Keyها بررسی می‌شود.
- آزمون stream encryption/decryption و تشخیص دستکاری واقعی اجرا شده است؛ `pg_dump`/`pg_restore` و Restore دیتابیس واقعی در این محیط موجود نبودند و اجرا نشده‌اند. تست `backup:pg` و `backup:restore:pg` روی دیتابیس واقعی انجام نشده است.

### 7. SSRF و DNS Rebinding

- IPهای خصوصی، loopback، link-local، shared، reserved، documentation و multicast برای IPv4/IPv6 رد می‌شوند.
- تمام پاسخ‌های DNS بررسی می‌شوند؛ وجود حتی یک پاسخ غیرعمومی باعث رد درخواست است.
- IP عمومی انتخاب‌شده به socket HTTPS pin می‌شود؛ درخواست دوم DNS برای اتصال انجام نمی‌شود.
- Redirect در درخواست خارجی مجاز نیست؛ SEO HEAD و دریافت تصویر از همین مسیر pin‌شده استفاده می‌کنند. بررسی لینک‌های داخلی در Production از `APP_URL` واقعی و امن استفاده می‌کند و دیگر به Host header درخواست متکی نیست.
- فقط HTTPS روی پورت استاندارد، بدون userinfo و fragment پذیرفته می‌شود.
- تست‌های سیاست IP، URL، DNS mixed-answer و callback pinning اجرا شده‌اند؛ درخواست اینترنتی واقعی عمداً اجرا نشده است. برای بررسی دسترسی daemon نیز `npm run check:antivirus` اضافه شد؛ فقط handshake با daemon واقعی را بررسی می‌کند و جایگزین تست EICAR نیست.

## تست‌های اجراشده

- `npm run test:infra`: **98 تست PASS، صفر FAIL** (84 تست Node.js و 14 تست TypeScript با Node type stripping).
- `npm run readiness`: **75 PASS، صفر Error، سه Warning** (lockfile، Migration history و node_modules).
- `node --check` برای فایل‌های MJS تغییرکرده: PASS.
- `node --experimental-strip-types --check` برای فایل‌های TypeScript تغییرکرده: PASS.
- `tsc --noEmit`: قابل تأیید نیست؛ محیط فاقد `node_modules` و declarationهای پروژه است و خطاهای گستردهٔ `next`, `react`, `@prisma/client`, `@types/node` و `sharp` گزارش می‌شود. این خروجی را خطای کد Stage 23.16 یا موفقیت TypeScript تلقی نکنید.
- `npm install --ignore-scripts --no-audit --no-fund`: در مهلت ۶۰ ثانیه تکمیل نشد؛ lockfile یا node_modules ناقص وارد بسته نشده است.
- `npm test`: اجرا نشد؛ `tsx: not found` و exit 127.
- `npm run build`: در مرحلهٔ `prebuild` متوقف شد؛ `@vladmandic/face-api` نصب نیست.
- ابزارهای `prisma`, `pg_dump`, `pg_restore` و `clamd` در میزبان حاضر موجود نبودند؛ بنابراین هیچ تست عملی دیتابیس یا daemon واقعی انجام نشد.

## مسدودکننده‌های Release

1. تولید Baseline واقعی با Prisma 5.22.0، بازبینی SQL و commit کردن تمام Migrationها.
2. نصب تمیز وابستگی‌ها و ایجاد lockfile معتبر از رجیستری قابل دسترس.
3. `prisma validate`, `prisma generate`, کل `npm test` و Next.js Build.
4. آزمون اتصال و Migration روی PostgreSQL staging خالی.
5. آزمون ClamAV واقعی در Production-like staging و EICAR test file (فقط در محیط آزمایشی مجاز).
6. آزمون هم‌زمانی Audit با دو یا چند process متصل به PostgreSQL واقعی و اجرای rechain staging در صورت وجود legacy.
7. آزمون کامل انتقال SQLite → PostgreSQL روی snapshot آزمایشی، شامل شمارش و روابط.
8. Backup واقعی با `pg_dump`، Restore واقعی به دیتابیس disposable خالی و مقایسهٔ مبدأ/مقصد.
9. آزمون شبکه‌ای SSRF در محیط staging کنترل‌شده و بازبینی مستقل امنیت.

**نتیجه:** Stage 23.16 اصلاحات کدی و تست‌های مستقل قابل اجرا را دارد، اما تا تکمیل موارد بالا برای Production مجاز نیست. هیچ Production یا دیتابیس اصلی تغییر نکرده است.
