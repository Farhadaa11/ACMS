# راهنمای نسخه یکپارچه

برای ساختار کل سامانه و مرز اتصال ماژول‌ها ابتدا این فایل‌ها را بخوانید:
- `START-HERE-FA.md`
- `UNIFIED-ARCHITECTURE-FA.md`
- `INTEGRATION-STATUS-FA.md`

**هشدار:** ادغام فایل‌ها به معنی اتصال عملیاتی اپ موبایل یا آماده‌بودن Production نیست. جزئیات وضعیت واقعی و تست‌های انجام‌نشده در گزارش ادغام ثبت شده است.

---

# راه‌اندازی سریع محلی با SQLite (پیشنهادی برای توسعه موقت)

برای اجرای محلی ACMS بدون PostgreSQL و Docker، از SQLite استفاده کنید. این حالت فقط برای توسعه و آزمایش است؛ برای اطلاعات واقعی متقاضیان یا بهره‌برداری سفارت مناسب/تأییدشده نیست.

**نیازمندی:** Node.js نسخهٔ 20.9 یا بالاتر و npm. در PowerShell، از پوشهٔ اصلی پروژه اجرا کنید:

```powershell
# فایل تنظیمات محلی را بسازید؛ اگر .env موجود و حاوی تنظیمات دیگری است، آن را ابتدا پشتیبان بگیرید.
Copy-Item .env.sqlite.example .env

# نصب وابستگی‌ها (در این بسته package-lock.json ارائه نشده است)
npm install

# تولید Prisma Client برای SQLite، ساخت جداول و درج داده‌های دمو
npm run setup:sqlite

# اجرای برنامه
npm run dev
```

سپس نشانی `http://localhost:3000` را باز کنید. دیتابیس محلی در `prisma/dev.db` ساخته می‌شود (مسیر `file:./dev.db` نسبت به فایل schema داخل پوشهٔ `prisma` است). فایل دیتابیس در `.gitignore` قرار دارد.

حساب‌های دمو فقط در همین محیط محلی فعال‌اند؛ نام‌های کاربری `admin`، `officer`، `finance` و `citizen` و رمز آزمایشی `Demo@12345` هستند. این حساب‌ها و رمزها را در محیط عملیاتی استفاده نکنید. `DEMO_MODE=true` در `.env.sqlite.example` صرفاً برای seed محلی است.

**بازگشت به PostgreSQL:** فایل `.env` را با تنظیمات PostgreSQL جایگزین کنید، سپس Prisma Client را برای PostgreSQL تولید و از مسیر Migrationهای بازبینی‌شده استفاده کنید. دیتابیس SQLite محلی به‌صورت خودکار به PostgreSQL منتقل نمی‌شود.

---

# ACMS — Afghan Consular Management System

این مخزن، بستهٔ توسعه‌ای ACMS است؛ وجود کد یا عبور از Build به‌تنهایی به معنی آمادگی بهره‌برداری یا مجاز بودن پردازش اطلاعات واقعی شهروندان نیست. فناوری‌های اعلام‌شده در `package.json`: Next.js 15.5.29، React 18، TypeScript و Prisma 5.22. مسیر هدف PostgreSQL است و schema SQLite برای سازگاری/مهاجرت نگه‌داری می‌شود.

**مبنای این بازبینی: آرشیو `ACMS-stage24-patched.zip`، بررسی ۱۸ نوامبر ۲۰۲۶.** این نسخه هنوز دو مانع استقرار مستند دارد: `package-lock.json` در بسته نیست و تاریخچهٔ Migration در `prisma/migrations` وجود ندارد. همچنین PostgreSQL، ClamAV، بازیابی Backup و آزمون امنیتی پویا در این محیط تأیید نشده‌اند؛ بنابراین استفادهٔ Production و ورود اطلاعات واقعی تا عبور از Release Gateها ممنوع است. گزارش بررسی: `ACMS-STAGE24-REVIEW-REPORT_FA.md`.

## استقرار با Docker و انتقال به سرور

برای اجرای Production با Docker Compose (برنامه Next.js، PostgreSQL 16 با TLS داخلی و ClamAV)، فایل `compose.yaml` و راهنمای `docs/DOCKER_DEPLOYMENT_FA.md` را ببینید. در Windows PowerShell ابتدا `scripts/prepare-docker-env.ps1` را اجرا و سپس دامنه واقعی HTTPS را در `.env.production` تنظیم کنید. فایل‌های محیطی حاوی رمز/کلید نباید وارد Git یا ZIP شوند. داده‌ها در Docker Volumes نگه‌داری می‌شوند؛ برای انتقال دیتابیس و مدارک باید Backup مستقل تهیه شود.

**محدودیت فعلی:** در بسته Stage 24، `package-lock.json` و Migration اولیه PostgreSQL وجود ندارد. تا تولید/بازبینی lockfile و baseline migration و اجرای آزمون واقعی روی PostgreSQL/ClamAV، این تنظیم Docker به معنی تأیید Production نیست.

## راه‌اندازی PostgreSQL مستقل از سرویس‌دهنده (بدون Docker)

معماری پروژه به PostgreSQL استاندارد متکی است و به سرویس‌دهنده خاصی وابسته نیست. راهنمای اصلی: `docs/POSTGRESQL_PORTABILITY_FA.md`؛ نگهداری Migrationها: `docs/PRISMA_MIGRATIONS_FA.md`. راهنمای اختصاصی Neon: `docs/NEON_SETUP_FA.md`.

`DATABASE_URL` اتصال runtime است. `DIRECT_URL` فقط زمانی لازم است که سرور برای runtime و Migration دو endpoint متفاوت (مثلاً pooler و direct) ارائه کند؛ در غیر این صورت ابزارهای ACMS آن را از `DATABASE_URL` مشتق می‌کنند. فایل `.env` در مخزن/بسته قرار نمی‌گیرد؛ `.env.example` را محلی کپی و تکمیل کنید.

**مهم:** در نسخهٔ مبنای Stage 23.14 هنوز Migration اولیه PostgreSQL وجود نداشت؛ در Stage 23.15 نیز به‌دلیل نبود Prisma CLI در محیط، SQL اولیه عمداً ساخته نشده است. ابتدا باید baseline از schema تولید و بازبینی شود؛ سپس فقط روی دیتابیس خالی/آزمایشی اعمال شود. از `prisma db push` روی دیتابیس production استفاده نکنید.

نیازمندی: Node.js 20.6 یا 22 و npm. Docker لازم نیست.

## حساب آزمایشی مدیر

- نشانی ورود: `/login`
- نام کاربری: `admin`
- رمز: `Demo@12345`

این رمز فقط برای محیط آزمایشی است و باید قبل از هر استقرار واقعی تغییر کند.

## قابلیت‌های پیاده‌سازی‌شده در این نسخه

- صفحه عمومی فارسی/دری، راست‌چین و واکنش‌گرا با نشان و تصاویر ارسالی
- فهرست خدمات کنسولی که از دیتابیس فعال خوانده می‌شود
- ثبت درخواست و تولید کد رهگیری یکتا
- پیگیری عمومی پرونده با کد رهگیری
- ورود مدیر با هش bcrypt، نشست JWT در کوکی HttpOnly و قفل موقت پس از پنج تلاش ناموفق
- پنل مدیر برای مشاهده درخواست‌ها، تغییر وضعیت پرونده و افزودن خدمت جدید
- تاریخچه رویدادهای تغییر وضعیت پرونده و Audit Log ورود/عملیات
- هدرهای امنیتی پایه و اعتبارسنجی ورودی با Zod

## مواردی که هنوز برای بهره‌برداری واقعی تکمیل نشده‌اند

این نسخه «MVP اجرایی/دمو» است، نه سامانه آماده دریافت اطلاعات واقعی شهروندان. بارگذاری امن مدارک، حساب دائمی شهروند، بازیابی رمز، مدیریت نقش و شعب، مدیریت اطلاعیه از پنل، فرم‌ساز پویا، پرداخت واقعی، اتصال پیامک/ایمیل، گزارش‌های کامل، آزمون نفوذ، محدودسازی نرخ در سطح IP، CSP و گردش‌کار تأیید دو مرحله‌ای در این بسته هنوز پیاده‌سازی نشده‌اند. ماژول‌های شهروندان/پرداخت/گزارش در پنل به‌صورت بخش توسعه علامت‌گذاری شده‌اند و نباید قابلیت فعال تلقی شوند.

## امنیت و استقرار

- هرگز از دیتابیس یا رمز آزمایشی در محیط واقعی استفاده نکنید.
- `AUTH_SECRET` را با `openssl rand -hex 32` تولید کنید.
- `DEMO_MODE=false` و `NODE_ENV=production` را تنظیم کنید و حساب آزمایشی را حذف یا رمز آن را تغییر دهید.
- پشت HTTPS و reverse proxy امن اجرا شود.
- نسخه SQLite برای مسیر قدیمی/دموی محلی حفظ شده است؛ برای PostgreSQL از `prisma/schema.postgres.prisma` و راهنمای `docs/POSTGRESQL_PORTABILITY_FA.md` استفاده کنید؛ راهنمای Neon صرفاً نمونهٔ تنظیمات یک سرویس‌دهنده است.
- برای اطلاعات حساس، ارزیابی امنیتی مستقل، سیاست نگهداری اسناد و مجوز رسمی پردازش داده ضروری است.

## مدل داده

`User`, `Service`, `ConsularRequest`, `Document`, `RequestEvent`, `Payment`, `Announcement`, `Complaint`, `AuditLog` در `prisma/schema.prisma` تعریف شده‌اند. مدل‌های Document و Payment زیرساخت داده‌ای اولیه‌اند؛ رابط و گردش‌کار کامل آن‌ها هنوز تکمیل نشده است.


## حساب‌های آزمایشی (رمز همه: Demo@12345)
`admin` مدیر کل · `officer` کارمند · `finance` مسئول مالی · `citizen` شهروند

## پس از تغییر schema
برای PostgreSQL فقط Migrationهای نسخه‌بندی‌شده را پس از بازبینی با `npm run db:migrate:pg` اعمال کنید. دستور قدیمی `prisma db push` به schema SQLite مربوط است و برای دیتابیس PostgreSQL/Production توصیه نمی‌شود.
پرداخت: `/pay` (آزمایشی)؛ تأیید مالی در پنل مدیریت ← پرداخت‌ها. اتصال درگاه واقعی: تابع `charge` در `app/api/pay/route.ts`.

---
## ACMS Enterprise 2.0
پنل مدیر کل: `/super` · نصب و وضعیت: `docs/ENTERPRISE_2_0.md` · تنظیم API نرخ دلار: `docs/EXCHANGE_RATE_API.md` · تست منطق: `npm test`.


---
## مسیریابی نقش‌ها، فیلدهای اجباری و تشخیص چهره
راهنما و محدودیت‌های امنیتی: `docs/ROLES_AND_FACE_FA.md`. تغییرات schema را با مسیر Migration متناسب با provider اعمال کنید؛ برای PostgreSQL از راهنمای مستقل سرویس‌دهنده استفاده کنید.


---
## زبان‌ها
پیش‌فرض دری؛ پشتو و انگلیسی از انتخاب‌گر زبان. راهنما: `docs/I18N_FA.md`.

## داشبورد شهروند انفرادی و خانوادگی

در نخستین ورود شهروند به `/account`، سامانه از او می‌خواهد نوع متقاضی را انتخاب کند:

- `SOLO`: داشبورد انفرادی برای پرونده‌ها و خدمات شخص متقاضی.
- `FAMILY`: داشبورد سرپرست خانواده با بخش مدیریت اعضا و وضعیت مستقل مدارک/احراز هر عضو.

انتخاب اولیه در `ApplicantProfile.householdType` نگهداری می‌شود و از رابط کاربری قابل تغییر مجدد نیست؛ اصلاح آن باید از مسیر پشتیبانی/کارمند مجاز انجام شود. اعضا در مدل `FamilyMember` و با ارتباط امن به حساب سرپرست ذخیره می‌شوند. APIهای `/api/account/household` و `/api/account/family` فقط برای نقش `CITIZEN` و فقط روی اطلاعات متعلق به همان سرپرست عمل می‌کنند.

این یادداشت تاریخی مربوط به SQLite است. در مسیر PostgreSQL، schema فعال PostgreSQL باید با Migration بازبینی‌شده به‌روزرسانی شود؛ برای اجرای آن از `docs/POSTGRESQL_PORTABILITY_FA.md` استفاده کنید و `db push` را روی دیتابیس واقعی اجرا نکنید.

**محدوده این مرحله:** انتخاب نوع داشبورد و ثبت/مدیریت فهرست اعضای خانواده پیاده‌سازی شده است. گردش کار کامل بارگذاری مدرک هر عضو، دریافت رضایت بیومتریک، عکس سه‌درچهار و تشخیص زنده/تطبیق چهره اعضای خانواده هنوز باید به‌عنوان مرحله بعدی به موتور Face فعلی متصل شود؛ وضعیت عضو تا آن زمان «در انتظار احراز» است و نباید به‌عنوان هویت تأییدشده تلقی شود.

---
## ثبت‌نام دو‌مسیره و شرط مدارک
گزارش و محدودیت‌ها: `docs/CHANGES_SIGNUP_TRACKS_FA_2026-11-14.md`.

---
## v6: پایداری تأیید چهره
گیرکردن حرکت سر، آستانهٔ سه‌ناحیه‌ای و گالری الگوهای تطبیقی: `docs/FACE_ROBUSTNESS_FA.md`. پس از نصب وابستگی‌ها، Migration مربوط به ستون `galleryEnc` باید روی دیتابیس مقصد اعمال و سپس `npm run build` اجرا شود؛ برای PostgreSQL از Migration نسخه‌بندی‌شده استفاده کنید.


## تولید و ذخیرهٔ PDF فرم رسمی

برای تولید PDF نهایی فرم، روی دستگاه/سروری که ACMS اجرا می‌شود باید Google Chrome یا Microsoft Edge نصب باشد. برنامه مسیرهای رایج را خودکار بررسی می‌کند. اگر مرورگر در مسیر دیگری نصب شده است، متغیر `ACMS_CHROMIUM_PATH` را در `.env` روی مسیر فایل اجرایی مرورگر قرار دهید. نمونه در ویندوز:

`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`

پس از تکمیل عکس (اگر خدمت لازم داشته باشد) و امضای متقاضی، زبان PDF را انتخاب و «تولید و ذخیرهٔ PDF» را بزنید. فایل PDF با رمزنگاری فضای خصوصی ذخیره و به همان پرونده در دستهٔ «فرم درخواست امضاشده» متصل می‌شود. کارمند دارای مجوز `case.review` می‌تواند فرم را فقط‌خواندنی مشاهده کند. دانلود فایل نیز از مسیر امن مدارک و مطابق سیاست دسترسی دستهٔ سند انجام می‌شود.

## STAGE64.28 — Unified password recovery (web + mobile)

- Shared Next.js API endpoints: `password-recovery/start`, `verify`, and `reset`.
- Web and Expo Mobile recovery screens call the same backend routes and use the same User/password/session records.
- Resetting the password increments `User.sessionVersion` and revokes active mobile sessions.
- Email recovery reuses ACMS's existing notification email provider; SMS recovery uses a configurable provider adapter.
- SMS recovery is limited to phone numbers with `phoneVerifiedAt`. Authenticated phone verification routes and a mobile profile UI are added.
- Details, required env variables, and deployment notes: `PASSWORD-RECOVERY-BACKEND-FA.md` and `.env.password-recovery.example`.
