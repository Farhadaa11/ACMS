# فعال‌سازی «واریز بانکی و بارگذاری فیش» — ACMS

## علت
در صفحهٔ `/pay` دکمهٔ «🏦 واریز بانکی و بارگذاری فیش» فقط وقتی فعال است که **هر دو** شرط برقرار باشد:
1. `PAYMENT_MODE` برابر `manual` (یا `both`) باشد. بدون این متغیر، حالت پیش‌فرض `OFF` است و پرداخت کاملاً بسته می‌ماند.
2. حساب بانکی معتبر (`BANK_CARD_NUMBER` و/یا `BANK_IBAN`) تنظیم شده باشد.

فایل `.env.sqlite.example` (که دستور مرحلهٔ 45C2 با `Copy-Item` روی `.env` کپی می‌کند) هیچ‌کدام را نداشت، و `compose.dev.yaml` فقط `PAYMENT_MODE` را داشت ولی حساب بانکی نه. ذخیرهٔ فیش هم به `DOC_ENC_KEY` (حداقل ۳۲ نویسه) نیاز دارد که در نمونهٔ SQLite نبود.

## تغییرات
- `.env.sqlite.example`: `PAYMENT_MODE=manual`، حساب نمونهٔ آزمایشی، و کلیدهای dev (`AUTH_SECRET`, `SESSION_SECRET`, `DOC_ENC_KEY`, …) اضافه شد.
- `compose.dev.yaml`: `BANK_CARD_NUMBER`, `BANK_IBAN`, `BANK_ACCOUNT_HOLDER` اضافه شد.
- `.env.production.example`: `PAYMENT_MODE=manual` و جای‌گذار حساب رسمی اضافه شد.
- تست جدید `tests/payment-env-example.test.mjs` (در `npm test` ثبت شد).
- هیچ کد برنامه‌ای (API / صفحه) تغییر نکرد.

## اجرا (PowerShell)
```powershell
# اگر .env دارید، این خطوط را به آن اضافه کنید (یا فایل نمونه را جایگزین کنید):
Copy-Item .env.sqlite.example .env
Remove-Item Env:PAYMENT_MODE -ErrorAction SilentlyContinue   # متغیر Shell بر .env اولویت دارد
npm run dev
```

## نکتهٔ مهم
شمارهٔ کارت و شبای داخل فایل‌ها **نمونهٔ آزمایشی** است، نه حساب واقعی سفارت. برای نمایش واقعی، حساب رسمی را جایگزین کنید.
در production فقط کارت ۱۶ رقمی با Luhn معتبر و شبای `IR` + ۲۴ رقم نمایش داده می‌شود.

## وضعیت تست
- `tests/payment-env-example.test.mjs`: اجرا شد، ۲ از ۲ پاس.
- ارسال واقعی فیش (آپلود، رمزنگاری، OCR، صف مالی) روی دیتابیس واقعی اجرا نشد؛ نیازمند `npm install` و اجرای محلی شماست.
