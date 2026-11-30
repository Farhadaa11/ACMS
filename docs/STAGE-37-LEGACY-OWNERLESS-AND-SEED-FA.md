# Stage 37 — بستن مسیر پرونده‌های بدون مالک + Workflow پیش‌فرض seed (وضعیت: Partial)

تاریخ: ۲۰۲۶-۱۱-۲۳. مبنا: ACMS-stage36.zip.

## تغییرات
- `lib/payment-core.ts`: `canActOnRequest` برای `userId=null` اکنون پیش‌فرض `DENIED` است؛ فقط با `{allowLegacyAnon:true}` (از `ACMS_ALLOW_LEGACY_ANON_PAYMENT=true`) به `ANON_LEGACY` برمی‌گردد. پرچم هرگز پرونده‌ی دارای مالک را باز نمی‌کند. تابع جدید `legacyAnonPaymentAllowed`.
- `app/api/pay`, `app/api/pay/manual`, `app/api/invoices`: پرچم به هر سه مسیر پاس داده شد.
- `prisma/seed.ts` (فقط DEMO_MODE): Workflow نمونه `STD-REVIEW` (دو گام: `case.review` ۴۸h، `case.approve` ۲۴h)؛ idempotent؛ گام‌ها در حالت DRAFT ساخته و سپس منتشر می‌شوند (سازگار با Trigger نسخه‌ی منتشرشده).
- `.env.example`: `ACMS_ALLOW_LEGACY_ANON_PAYMENT="false"`.
- تست جدید: `tests/stage37-legacy-and-seed.test.ts` (۳ تست) + به‌روزرسانی `tests/payment.test.ts`.

## نتیجه‌ی اجرا
`npm test`: ۶۹۸ تست، ۶۹۳ موفق، ۰ ناموفق، ۵ رد‌شده (همان ۵ تست sharp). `npm run test:infra` و `api-route-guards`: ۰ ناموفق. جهش (حذف پرچم از `/api/pay`) توسط تست جدید گرفته شد.

## هنوز
- `maxActiveCases` پیش‌فرض ۲۵ در Schema دارد؛ یافته‌ی Stage 36 در این مورد منتفی است.
- `STD-REVIEW` با سرور واقعی/PostgreSQL اجرا نشده: NOT VERIFIED.
- تأثیر بر کاربران ناشناس قدیمی: پس از استقرار، پرونده‌های بدون مالک دیگر پرداخت نمی‌شوند مگر پرچم روشن شود.
- موارد Blocked قبلی (lockfile، prisma validate، Baseline، Docker، build، E2E) بدون تغییر.
