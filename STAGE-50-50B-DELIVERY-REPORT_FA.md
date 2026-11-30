# گزارش تحویل ACMS — Stage 50 و Stage 50B

## مبنای کار
- منبع: `ACMS-stage49-all-forms.zip`
- اصلاحات Stage 50B: `stage50b-test-fixes.zip`
- گزارش‌های مبنا: `STAGE-50-AUDIT-REPORT_FA.md` و `STAGE-50B-TEST-FIXES_FA.md`

## تغییرات اعمال‌شده
چهار فایل تست Stage 50B در سورس Stage 49 ادغام شدند:
- `tests/official-form-stage48.test.ts`
- `tests/service-docs-gate.test.ts`
- `tests/service-docs.test.ts`
- `tests/special-identity-core.test.ts`

طبق گزارش تحویلی Stage 50B، این چهار فایل پس از اصلاح مجموعاً ۳۳ تست موفق و صفر تست ناموفق داشته‌اند. در این محیط اجرای مجدد آن نتیجه ممکن نشد؛ `node_modules` و `tsx` در بسته موجود نیست و اجرای مستقیم Node 22 نیز به‌دلیل importهای بدون پسوند `.ts` در تست‌ها با خطای resolve متوقف شد. بنابراین نتیجهٔ گزارش قبلی به‌عنوان اجرای مجدد مستقل این تحویل معرفی نمی‌شود.

## یافته‌های مهم معماری
- PostgreSQL schema موجود است: `prisma/schema.postgres.prisma`.
- ابزارهای preflight، deploy، status و ساخت baseline در سورس وجود دارند.
- `prisma/migrations` در نسخهٔ مبنا وجود ندارد.
- اسکریپت `scripts/create-pg-baseline.mjs` برای تولید migration اولیه از Prisma CLI استفاده می‌کند و عمداً ایجاد baseline را به محیط disposable/staging و تأیید صریح محدود کرده است.
- `node_modules` و lockfile در ZIP مبنا موجود نیستند.

## محدودیت و تصمیم ایمنی
Migration اولیهٔ PostgreSQL در این بسته ساخته نشده است؛ چون Prisma CLI نصب نیست و ساخت SQL دستی از روی schema بزرگ، بدون اجرای `prisma migrate diff` و بازبینی خروجی، خطر ایجاد baseline ناقص یا ناسازگار دارد. همچنین migration نباید روی دیتابیس عملیاتی یا دیتابیس دارای داده اجرا شود. پس Stage 51 هنوز باز است و باید ابتدا در محیط توسعه/استیجینگ disposable با وابستگی‌های نصب‌شده تولید و بازبینی شود.

## تست‌های این نوبت
- بررسی ساختار ZIP و وجود فایل‌های اصلی: موفق
- ادغام چهار فایل تست Stage 50B: موفق
- اجرای مجدد چهار تست با Node 22: اجرا شد اما به علت نبود resolver/tsx پروژه و importهای extensionless قابل اجرا نبود؛ نتیجهٔ تست محصول محسوب نمی‌شود.
- `npm install`, Prisma validate/generate, Next build, PostgreSQL integration و سناریوی ۲۷ مرحله‌ای: اجرا نشدند.

## وضعیت مراحل
- Stage 50 ممیزی: طبق گزارش Stage 50 انجام شده.
- Stage 50B اصلاح fixtureهای تست: تغییرات در سورس ادغام شده.
- Stage 51 Migration نسخه‌بندی‌شده PostgreSQL: باز / نیازمند محیط دارای Prisma و PostgreSQL آزمایشی.
- Stage 52 تا 64: شروع نشده‌اند.

**درصد پیشرفت کل سامانه اعلام نمی‌شود**؛ چون build، دیتابیس واقعی و سناریوی انتها‌به‌انتها در این محیط تأیید نشده‌اند.

## الحاقیه — ادامهٔ Stage 51 (۲۰۲۶-۱۱-۲۷)

- بستهٔ Stage 50B بازگشایی و سلامت ZIP بررسی شد.
- Schema فعال SQLite (`schema.prisma`) با Schema PostgreSQL (`schema.postgres.prisma`) با ابزار مقایسهٔ خود پروژه برابر گزارش شد.
- مجموعهٔ آزمون‌های مهاجرت و زیرساخت: ۵۸ موفق، ۰ ناموفق، ۰ ردشده.
- تولید/اجرای Migration واقعی انجام نشد؛ در محیط فعلی `node_modules` و PostgreSQL وجود ندارد.
- جزئیات محدودیت‌ها و دستورهای امن PowerShell در `STAGE-51-REPORT_FA.md` ثبت شده‌اند.
