# اصلاح خطای انتخاب Provider دیتابیس — ACMS

## علت
اسکریپت `dev` در `package.json` پیش از اجرای Next.js همیشه `--provider=postgresql` را به `scripts/generate-prisma.mjs` می‌داد. این آرگومان، مقدار `ACMS_DB_PROVIDER=sqlite` را نادیده می‌گرفت و Prisma Client مربوط به PostgreSQL تولید می‌کرد؛ بنابراین Runtime با URL از نوع `file:` خطای PostgreSQL می‌داد.

## اصلاح
اسکریپت توسعه اکنون Provider را از `ACMS_DB_PROVIDER` در محیط/فایل `.env` می‌خواند:

`node scripts/generate-prisma.mjs && node scripts/run-next.mjs dev`

اسکریپت‌های تولید و Build مخصوص PostgreSQL بدون تغییر مانده‌اند.

## اجرای توسعه با SQLite در Windows PowerShell
در `.env` ریشه پروژه:

```env
ACMS_DB_PROVIDER="sqlite"
DATABASE_URL="file:./dev.db"
```

سپس:

```powershell
npm run dev
```

## اجرای توسعه با PostgreSQL
در `.env` مقدار `ACMS_DB_PROVIDER="postgresql"` و `DATABASE_URL` معتبر PostgreSQL قرار دهید، سپس `npm run dev` اجرا کنید.

این اصلاح هیچ فایل دیتابیس را حذف، Reset یا بازسازی نمی‌کند. پیش از اجرای برنامه، کلاینت مطابق Provider انتخاب‌شده دوباره تولید می‌شود.
