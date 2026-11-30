# مرحلهٔ ۴۳ — رفع باگ Workflow و افزودن بایگانی و صدور

## رفع باگ‌ها (آزمون‌شده)
- `lib/workflow-engine-core.ts`: importِ جاافتادهٔ `checkStudentTravelRequestDocuments` و `isDocumentReviewStep` اضافه شد (پیش‌تر هر تأیید Workflow با ReferenceError می‌شکست؛ ۴ آزمون `engines` شکست می‌خوردند).
- `tests/api-route-guards.test.ts`: `authDevice` به الگوی نگهبان افزوده شد و `/api/verify` (عمومی، rate-limited) در فهرست عمومی‌ها ثبت شد.

## افزوده‌شده (آزمون واحد با db جعلی؛ ۹ آزمون)
- `lib/archive-issuance-core.ts`: `archiveRequestWith` (IN_PROGRESS → ARCHIVED) و `issueRequestWith` (ARCHIVED → ISSUED)؛ تراکنش Serializable، idempotent، شمارهٔ یکتا، شرط پرداخت PAID، تأیید آخرین نسخهٔ همهٔ مدارک، متعلق‌بودن فایل سند به همان پرونده، Audit در همان تراکنش (شکست Audit کل عملیات را برمی‌گرداند).
- `lib/request-status.ts`: وضعیت‌های `ARCHIVED` و `ISSUED`؛ ورود به آن‌ها فقط با `viaRecord` (حتی override دور نمی‌زند).
- `prisma/schema.prisma` و `schema.postgres.prisma`: مدل‌های `ArchiveRecord` و `IssuanceRecord` (یکتا بر requestId؛ شمارهٔ بایگانی یکتا؛ شمارهٔ سند یکتا در هر docType).
- `prisma/postgres-constraints/010_stage43_archive_issuance.sql`: قید طول شماره و trigger «صدور بدون بایگانی ممنوع».
- مسیرهای `POST /api/admin/requests/archive` و `/issue` (نقش + دامنهٔ دسترسی + `case.approve`).
- `lib/portal-core.ts`: نگاشت گروه نمایش شهروند.

## تصمیم طراحی
مسیر مستقیم IN_PROGRESS → READY_FOR_PICKUP/COMPLETED برای سازگاری با خدمات فعلی حفظ شد؛ یعنی بایگانی/صدور هنوز برای همهٔ خدمات اجباری نیست. برای اجباری‌کردن، فلگ سطح خدمت (مثلاً `Service.requiresIssuance`) لازم است و نیاز به تصمیم شما دارد.

## تست‌نشده / انجام‌نشده
- `prisma validate/generate`، `tsc`، ESLint، `next build`، PostgreSQL واقعی (از جمله trigger و Serializable واقعی): **NOT VERIFIED** (شبکه و node_modules نبود). مسیرهای API و مدل‌های جدید هرگز کامپایل نشده‌اند.
- UI برای بایگانی/صدور و داشبورد مستقل بایگانی/صدور؛ نقش‌های اختصاصی «کارمند بایگانی» و «کارمند صدور» (فعلاً `case.approve`).
- مهر الکترونیکی «پرداخت شد» / «تأیید شد» روی PDF، سربرگ رسمی و PDF پرونده: وجود ندارد (فقط اعتبارسنجی آپلود PDF هست).
- `package-lock.json`، backup/restore روی PostgreSQL.
