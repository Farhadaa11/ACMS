# مرحلهٔ ۳۹ — اصلاح خطاها (نسخهٔ کامل)

## باگ‌های اصلاح‌شده
- **ثبت‌نام / تأیید زنده:** شرط `ch.stage!==4` به `STAGES.length` (۳) تغییر کرد؛ پیش‌تر همهٔ ثبت‌نام‌ها با «تأیید زنده منقضی شد» رد می‌شدند. تست رگرسیون: `tests/register-live-stage.test.ts`.
- **ثبت‌نام / کلیدها:** اگر `ID_ENC_KEY` یا `ID_HASH_KEY` ناقص باشد، خطای ۵۰۳ با پیام روشن (به‌جای ۵۰۰ مبهم). سقف تلاش ثبت‌نام با `REGISTER_RATE_MAX` قابل تنظیم است (توسعه ۲۰۰، production ده).
- **TypeScript:** `overrideReason` در schema ادمین، نوع `d:string` در `lib/validation/profile.ts`.
- **ESLint:** حذف کامنت `no-var-requires` تعریف‌نشده؛ export نام‌دار در `eslint.config.mjs`؛ `alt` تصویر نشان در داشبورد.
- **removeChild:** غیرفعال‌کردن ترجمهٔ خودکار مرورگر (`translate="no"` و متای `notranslate`) در `app/layout.tsx`.
- **صفحهٔ پرداخت:** کارت اطلاعات بانکی با رنگ‌های ثابت (مستقل از Tailwind) و کلاس `payForm` برای فرم فیش و شکایت.
- **نرخ دلار:** اگر `RATE_PROVIDER_FORMAT` خالی باشد و آدرس tgju باشد، خودکار `tgju-html` انتخاب می‌شود.

## ابزارهای جدید
- `node scripts/dev-fix.mjs` — ساخت کلیدهای `.env`، تنظیم tgju، پاک‌کردن شمارندهٔ rate limit.
- `node scripts/fix-env.mjs` — تعمیر `.env` (خطوط چسبیده، کلیدهای تکراری)، با `.env.bak`.
- `npx tsx scripts/rate-fetch-now.ts` — دریافت و ذخیرهٔ فوری نرخ دلار.
- `npm run dev:phone` — دسترسی از گوشی در همان Wi-Fi (دوربین نیاز به HTTPS دارد).
- `.vscode/settings.json` — خاموش‌کردن هشدار `Unknown at rule @tailwind`.

## اجرا (SQLite محلی، ویندوز)
```
node scripts/fix-env.mjs
node scripts/dev-fix.mjs
npm.cmd run db:push
npm.cmd run dev:sqlite
```
فایل `.env` شما داخل این بسته نیست و بازنویسی نمی‌شود.
