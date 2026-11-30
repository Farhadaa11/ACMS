# ماژول صرافی و انتقال پول
طراحی و توسعه: فرهاد علیزهی

## بخش‌ها
| مسیر | کار |
|---|---|
| `/exchange` | صفحهٔ شهروند: محاسبهٔ زندهٔ نرخ/کارمزد، ثبت درخواست، مراحل کار |
| `/dashboard/transfers` | پنل کارکنان: ثبت نرخ، تأیید تطبیق، تأیید مالی، ارسال به شریک، تکمیل |
| `/api/transfers` | GET محاسبه، POST ثبت (با idemKey برای جلوگیری از تکرار) |
| `/api/admin/transfers` | GET فهرست، POST ثبت نرخ، PATCH تغییر وضعیت |
| `lib/transfer-core.ts` | محاسبه با BigInt، ماشین وضعیت، دروازهٔ تطبیق (تست‌شده) |
| `lib/partners/adapter.ts` | تنها نقطهٔ اتصال به بانک/صرافی |

## گردش وضعیت
PENDING_SCREENING → SCREENED_CLEAR (کارمند انسانی) → APPROVED (مدیر مالی، غیر از کارمند قبلی) → SUBMITTED (آداپتور شریک) → COMPLETED
شاخه‌ها: ON_HOLD / REJECTED / CANCELLED / FAILED

## وصل‌کردن بانک یا صرافی واقعی
1. با شریک دارای مجوز قرارداد ببندید و مستندات API رسمی او را بگیرید.
2. در `Partner` ثبت کنید (مجوز، انقضا) و `legalCleared` را فقط پس از تأیید حقوقی/تطبیق بزنید و `active` کنید.
3. آداپتور او را در `lib/partners/adapter.ts` بنویسید (قالب در همان فایل) و در `REG` ثبت کنید. آدرس و کلید فقط در env.
4. `TRANSFER_LIVE=true` را تنها پس از آزمون در sandbox شریک روشن کنید.
بدون `legalCleared`، مجوز معتبر و شریک فعال، سامانه ارجاع را مسدود می‌کند.

## env
`TRANSFER_FEE_BPS` (پیش‌فرض ۱۰۰ = ۱٪)، `TRANSFER_FEE_MIN`، `FX_MAX_AGE_HOURS` (پیش‌فرض ۶)، `WATCHLIST` (نام‌ها با `|`)، `LIMIT_IRT`، `LIMIT_USD`، `TRANSFER_LIVE`، `TRANSFER_ALLOW_MOCK`.

## آنچه نیست
- اتصال واقعی به بانک ملی ایران یا بانک ملی افغانستان: بدون قرارداد و مستندات رسمی نوشته نمی‌شود.
- فهرست تحریم: `WATCHLIST` فقط قلاب ساده است؛ برای کار واقعی از سرویس رسمی پایش تحریم استفاده کنید.
- حسابداری کامل دفتر کل، تطبیق بانکی روزانه، گزارش‌دهی به مراجع قانونی.

## Tailwind
صفحه‌های `/exchange` و `/dashboard/transfers` با Tailwind CSS 3 نوشته شده‌اند. `preflight` عمداً خاموش است تا `globals.css` و ظاهر صفحه‌های قبلی تغییر نکند، و `content` فقط به همین دو پوشه اشاره دارد. بعد از `git pull`: `npm install` (tailwindcss، postcss، autoprefixer به devDependencies اضافه شده‌اند).
برای استفاده در صفحه‌های دیگر، مسیر آن‌ها را به `content` در `tailwind.config.ts` اضافه کنید و `import '../tailwind.css'` بگذارید.
