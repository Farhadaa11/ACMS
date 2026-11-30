# تغییرات مراحل ۴ و ۵ (تعرفه/ارز یکپارچه، فاکتور و پرداخت)

## فایل‌های جدید
- `lib/payment-core.ts` (منطق خالص: حالت پرداخت، ماشین وضعیت پرداخت، مالکیت، امضای HMAC، تصمیم Callback)
- `lib/payment.ts` (آزادسازی پرداخت ناموفق)، `lib/pricing-core.ts` و `lib/pricing.ts` (قیمت جاری خدمت)
- `lib/gateway/adapter.ts` (قرارداد درگاه؛ بدون Adapter ثبت‌شده، حالت GATEWAY بسته می‌ماند)
- `app/api/pay/callback/route.ts`، `tests/payment.test.ts`، `tests/pricing.test.ts`

## فایل‌های تغییرکرده
`app/api/pay/route.ts` (بازنویسی)، `app/api/invoices/route.ts`، `app/api/services/route.ts`، `app/api/admin/requests/route.ts`، `app/api/admin/[res]/route.ts`، `app/pay/page.tsx`، `app/register/page.tsx`، `app/visa/page.tsx`، `app/dashboard/page.tsx`، `app/login/page.tsx`، `prisma/schema.prisma` (افزایشی)، `lib/i18n/dict-messages.ts`، `.env.example`، `package.json`

## تغییر دیتابیس (افزایشی، nullable، بدون حذف)
`Payment`: `gateway`، `gatewayRef` (یکتا)، `gatewayTxId` (یکتا)، `failureCode`، `verifiedAt`، `rejectReason` و ایندکس `(requestId,status)`.
قبل از اجرای `prisma db push` بکاپ بگیرید (`/api/admin/backup`).

## رفتار جدید
- پرداخت فقط از فاکتور معتبر؛ مسیر `Service.fee` حذف شد. `PAYMENT_MODE`: off | manual | gateway | demo (demo در production بسته).
- مالکیت پرونده برای پرداخت و صدور فاکتور؛ فاکتور معتبر دوباره استفاده می‌شود و پس از انقضا با نرخ روز صادر می‌شود.
- Callback: اصالت ← تطبیق مبلغ ← استعلام سرور ← یکتایی شناسه تراکنش؛ موفق = VERIFIED و ورود به صف مالی.
- قیمت همه‌ی صفحات از تعرفه × نرخ جاری؛ تغییر مستقیم `Service.fee` از پنل ممنوع شد.
- پرداخت نهایی پرونده بر پایه‌ی فاکتور/تعرفه کنترل می‌شود.

# مرحله ۶: واحد مالی
- `lib/finance-core.ts` (خالص): تصمیم تأیید/رد و گزارش مغایرت؛ `tests/finance.test.ts` (۹ تست).
- `PATCH /api/admin/payments`: `action=approve|reject`؛ رد فقط با دلیل (حداقل ۳ نویسه)؛ تأیید فقط با مبلغ برابر فاکتور غیرباطل؛ به‌روزرسانی شرطی روی وضعیت صف (جلوگیری از دو تصمیم هم‌زمان)؛ رد، پرونده را به `UNPAID` برمی‌گرداند و به واحد اجرایی ارجاع نمی‌دهد.
- `GET /api/admin/finance/reconcile`: گزارش مغایرت (مبلغ، پرداخت بدون فاکتور، فاکتور PAID بدون پرداخت، پرداخت تکراری، ماندن در صف) در دامنه‌ی دسترسی.
- `components/AdminModules.tsx`: دکمه‌ی رد با دلیل، برچسب وضعیت‌های جدید، نمایش دلیل رد، گزارش مغایرت.
- هنوز نیست: گزارش استرداد، گزارش تخفیف‌ها و خروجی Excel/PDF مالی.
