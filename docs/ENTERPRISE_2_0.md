# ACMS Enterprise 2.0 — نصب و وضعیت

## نصب
```bash
cp .env.example .env    # AUTH_SECRET، DOC_ENC_KEY، CRON_SECRET و متغیرهای نرخ را پر کنید
npm install             # sharp هم نصب می‌شود (فشرده‌سازی تصاویر)
npx prisma generate && npx prisma db push && npx prisma db seed
npm test && npm run dev
```
`db push` فقط جدول/ستون اضافه می‌کند (فیلدهای جدید اختیاری یا دارای پیش‌فرض‌اند)؛ **پیش از اجرا از dev.db نسخه‌ی پشتیبان بگیرید.** پروژه از ابتدا migration نداشته؛ برای تولید پیشنهاد می‌شود `prisma migrate` با baseline راه‌اندازی شود.

## ورود: `admin` ← `/super` (یا دکمه‌ی «پنل مدیر کل» در داشبورد)
## واحدها: دلار=سنت، تومان=عدد صحیح، نرخ=تومان/دلار. فرمول: `round(سنت × نرخ ÷ ۱۰۰)` سپس گرد به `roundingUnit`.

## تعرفه‌های قبلی
`Service.fee` (قدیمی) دست نخورده است. تعرفه‌ی دلاری باید از «تعرفه‌ها» تعریف شود؛ بدون آن فاکتور صادر نمی‌شود. `/api/pay` اگر فاکتور باشد از آن استفاده می‌کند، وگرنه مسیر قدیمی (مگر `FINANCE_STRICT=true`).

## گالری تاریخ
جست‌وجو از Openverse (API رسمی، فقط CC0/PDM/BY/BY-SA). تصویر در سرور فشرده و ذخیره می‌شود؛ بدون alt/منبع/مجوز قابل تأیید نیست. متن دوره‌های تاریخی پیش‌نویس و خالی است؛ باید مورخ بازبینی کند.

## پشتیبان‌گیری
`/super` ← «پشتیبان‌گیری» (نیازمند `security.manage` و `BACKUP_ENC_KEY`). فقط پایگاه داده‌ی SQLite رمزگذاری‌شده پشتیبان‌گیری می‌شود؛ `storage/documents` و `storage/media` را جداگانه کپی کنید. بازیابی دستی: `BACKUP_ENC_KEY=… npx tsx scripts/restore-backup.ts in.db.enc out.db`.

## وضعیت صادقانه‌ی آزمون
اجرا و تأییدشده: ۲۳ تست منطق خالص + بررسی نحوی TypeScript. اجرا‌نشده تا زمان نصب وابستگی‌ها: build، Prisma، تست‌های API/E2E، تست موبایل واقعی، آزمون نفوذ.
