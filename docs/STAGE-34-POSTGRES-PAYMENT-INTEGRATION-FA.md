# مرحلهٔ ۳۴ — آزمون یکپارچهٔ رقابت پرداخت در PostgreSQL

## هدف

این مرحله یک آزمون یکپارچهٔ واقعی و قابل اجرای محلی اضافه می‌کند تا قید یکتای `Payment.gatewayTxId` و آزادسازی رزرو پرداخت بازنده، به‌جای بررسی صرفاً ساختاری کد، روی PostgreSQL آزمایش شوند.

## فایل‌های افزوده‌شده

- `compose.stage34-payment-test.yaml`: PostgreSQL 16 موقت، فقط روی `127.0.0.1:55432`، بدون volume پایدار.
- `tests/payment-postgres.integration.test.ts`: دو پرداخت مستقل را هم‌زمان با یک شناسهٔ تراکنش به‌روزرسانی می‌کند؛ انتظار می‌رود یکی موفق و دیگری با `P2002` رد شود. سپس تابع واقعی `releaseFailed` را برای پرداخت بازنده اجرا و وضعیت پرداخت، پرونده و فاکتور را بررسی می‌کند.

## اجرای آزمون در Windows PowerShell

از پوشهٔ اصلی پروژه:

```powershell
docker compose -f compose.stage34-payment-test.yaml up -d --wait
npm ci
$env:ACMS_DB_PROVIDER = "postgresql"
$env:DATABASE_URL = "postgresql://acms_test:acms_local_test_only@127.0.0.1:55432/acms_payment_test?schema=public"
$env:DIRECT_URL = $env:DATABASE_URL
node scripts/generate-prisma.mjs --provider=postgresql
npx prisma db push --schema prisma/schema.postgres.prisma
$env:ACMS_RUN_PG_PAYMENT_INTEGRATION = "1"
npx tsx --test tests/payment-postgres.integration.test.ts
```

پس از پایان:

```powershell
docker compose -f compose.stage34-payment-test.yaml down
```

## حفاظ‌های ایمنی

- آزمون فقط با `ACMS_RUN_PG_PAYMENT_INTEGRATION=1` اجرا می‌شود.
- آزمون فقط اتصال محلی را می‌پذیرد.
- نام دیتابیس باید دقیقاً `acms_payment_test` باشد؛ آدرس دیتابیس تولیدی پذیرفته نمی‌شود.
- Compose از volume دائمی استفاده نمی‌کند و پورت فقط روی loopback منتشر می‌شود.
- آزمون داده‌های fixture خود را در پایان حذف می‌کند.

## وضعیت اعتبارسنجی در محیط تولید فایل

در محیط ساخت این بسته، Docker نصب/در دسترس نبود و وابستگی‌های npm نصب نشده بودند؛ بنابراین اجرای PostgreSQL واقعی ممکن نشد. آزمون یکپارچه به‌صورت کد و دستورالعمل قابل اجرا آماده شده است، اما نتیجهٔ اجرای واقعی آن باید روی Windows/Docker کاربر ثبت شود. این آزمون در مجموعهٔ عمومی `npm test` قرار نگرفته تا بدون رضایت صریح و بدون دیتابیس اختصاصی اجرا نشود.
