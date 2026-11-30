# Stage 33 — سیستم مالی و نرخ ارز (وضعیت: Partial)

تاریخ: ۲۰۲۶-۱۱-۲۱. همهٔ ادعاهای زیر با اجرای واقعی `npm test` (۶۳۹ تست، ۶۳۴ موفق، ۰ ناموفق، ۵ رد شده به‌دلیل نبودن `sharp` در محیط ساخت) و جهش‌های عمدی پشتیبانی می‌شوند، مگر آنکه NOT VERIFIED نوشته شده باشد.

## اصلاح‌ها
1. **تأیید پرداخت تکراری** (`lib/finance-core.ts`، `app/api/admin/[res]/route.ts`): تأیید روی فاکتور PAID رد می‌شود؛ داخل تراکنش، فاکتور فقط از ISSUED/PENDING_APPROVAL و پرونده فقط اگر PAID نباشد تغییر می‌کند، وگرنه rollback + ۴۰۹ + ممیزی `PAYMENT_FINANCE_BLOCKED`.
2. **ممیزی هم‌تراکنشی**: `PAYMENT_APPROVED/REJECTED` با `writeAuditTx` داخل همان تراکنش نوشته می‌شود (پیش‌تر بعد از commit بود).
3. **مغایرت‌گیری دقیق** (`app/api/admin/finance/reconcile/route.ts`): فاکتور هر پرداخت با شناسه گرفته می‌شود؛ «فاکتور PAID بدون پرداخت تأییدشده» و «چند پرداخت APPROVED» مستقیم از دیتابیس (بدون وابستگی به پنجرهٔ ۲۰۰۰ردیفی) محاسبه می‌شوند.
4. **نرخ دلار tgju** (`lib/rate/tgju.ts`، `lib/rate/service.ts`): ارائه‌دهندهٔ `RATE_PROVIDER_FORMAT=tgju-html` با فهرست مجاز نشانی، سقف حجم، ریال→تومان، بررسی تازگی (`RATE_PROVIDER_MAX_OBS_AGE_DAYS`، پیش‌فرض ۴) و سازگاری با قیمت پایانی آرشیو. `npm run rate:check` برای آزمون واقعی بدون دیتابیس.

## NOT VERIFIED — نیازمند اجرای واقعی
- رفتار تراکنش‌ها و `groupBy(... having ...)` روی PostgreSQL واقعی (تست‌ها ایستا/منطق خالص‌اند، نه Integration).
- پارسر tgju روی HTML خام و پاسخ واقعی سرور (فقط با متن نمونه آزموده شده؛ ممکن است سایت درخواست سرور را مسدود کند). شرایط استفادهٔ tgju کپی محتوا را بدون موافقت مکتوب منع کرده؛ برای عملیات از وب‌سرویس رسمی استفاده شود.
- `tsc --noEmit` و lint پس از این تغییرات روی ماشین مقصد.

## Stage 29 (بخش اول): کلید خارجی Payment.invoiceId
- `prisma/schema.prisma` و `prisma/schema.postgres.prisma`: رابطهٔ `Payment.invoice → Invoice` با `onDelete: Restrict` و `Invoice.payments` اضافه شد (افزایشی؛ ستون‌ها تغییر نکردند). برابری دو schema (به‌جز datasource) حفظ شد.
- `prisma/postgres-constraints/005_payment_invoice_fk.sql`: همان قید با همان نام، تکرارپذیر و `NOT VALID` برای دادهٔ موجود (پیش از `VALIDATE` تعداد یتیم‌ها باید ۰ باشد).
- NOT VERIFIED: `prisma validate` و `db push` با این رابطه، و اجرای SQL روی PostgreSQL واقعی. اگر دیتابیس شما ردیف Payment با `invoiceId` ناموجود دارد، `db push` روی آن شکست می‌خورد؛ روی دیتابیس تازهٔ آزمایشی مشکلی نیست.
- `schema.sqlite-source.prisma` عمداً به‌روز **نمی‌شود**: فقط ساختار SQLite قدیمی را برای خواندن داده در اسکریپت مهاجرت توصیف می‌کند و ۱۱ مدل «عقب‌مانده» (Workflow، Assignment، SLA، ConsulateHoliday، DocumentAccessGrant، SupportTicket) جدول‌های جدیدی‌اند که در SQLite قدیمی وجود ندارند. (توصیهٔ قبلی به به‌روزرسانی آن اشتباه بود.)

## باقی‌مانده در Stage 33
نسخه‌بندی تعرفه، گزارش حسابداری، تست PostgreSQL پرداخت (`test:payment:pg`)، بازبینی callback درگاه.
