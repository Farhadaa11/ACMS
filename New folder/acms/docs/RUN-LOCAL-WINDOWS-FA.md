# اجرای واقعی ACMS روی Windows + Docker (بر پایهٔ اسکریپت‌های موجود پروژه)

> وضعیت: **NOT VERIFIED** — این مراحل از روی `package.json`، `scripts/*` و `docs/*` استخراج شده‌اند و در محیط ساخت (بدون اینترنت/Docker/PostgreSQL) اجرا نشده‌اند. هر مرحله‌ای که خطا داد، خروجی کامل همان مرحله را گزارش کنید.

## ۰. پیش‌نیاز
Node.js ≥ 20، Docker Desktop (Compose v2)، PowerShell، اینترنت برای npm.

## ۱. وابستگی‌ها و lockfile (فعلاً `package-lock.json` در پروژه نیست)
```powershell
npm install
npm run lockfile:generate     # سپس package-lock.json تولیدشده را بازبینی و commit کنید
```
از این پس در CI/Docker از `npm ci` استفاده می‌شود.

## ۲. مانع اصلی: baseline مهاجرت PostgreSQL وجود ندارد
`prisma/migrations/` در پروژه **نیست**؛ بنابراین `prisma migrate deploy` / `npm run db:migrate:pg` روی دیتابیس خالی جدولی نمی‌سازد. ابتدا (طبق `docs/PRISMA_MIGRATIONS_FA.md`):
```powershell
$env:ACMS_ALLOW_CREATE_PG_BASELINE="1"; $env:ACMS_PG_BASELINE_TARGET="disposable"
npm run db:baseline:pg        # فقط SQL تولید می‌کند، به دیتابیس وصل نمی‌شود
```
فایل `prisma/migrations/<زمان>_*/migration.sql` را **بازبینی** کنید (باید جدول‌های Workflow*، SlaExtension، SlaEvent، RequestAssignment را داشته باشد) و commit کنید. محدودیت‌های Check/Unique دستی PostgreSQL در `prisma/postgres-constraints/001…005_*.sql` هستند؛ طبق `docs/POSTGRES_MIGRATION_PLAN_FA.md` جدا اعمال و تأیید شوند (از جمله `004_workflow_assignment_sla.sql`).

## ۳. اعتبارسنجی و تست‌های بدون دیتابیس
```powershell
npm run db:validate:pg
npm test
npm run test:infra
```
(در محیط ساخت بدون `node_modules`: `npm test` ← ۶۷۵ تست، ۶۷۰ موفق، ۵ رد‌شده به‌دلیل نبود `sharp`؛ با `npm install` آن ۵ هم اجرا می‌شوند.)

## ۴. Docker (سه سرویس: app، db با TLS، clamav)
```powershell
.\scripts\prepare-docker-env.ps1     # کلیدهای تصادفی؛ سپس APP_URL را در .env.production اصلاح کنید
docker compose config
docker compose build --pull
docker compose up -d
docker compose ps
docker compose exec app node -e "fetch('http://127.0.0.1:3000/api/health').then(async r=>{console.log(r.status, await r.text());process.exit(r.ok?0:1)}).catch(e=>{console.error(e);process.exit(1)})"
```
مهاجرت هرگز به startup برنامه وصل نیست؛ در پنجرهٔ کنترل‌شده، **پس از Backup**:
```powershell
npm run db:preflight:pg
npm run db:status:pg
npm run db:migrate:pg
```
هرگز `docker compose down -v` نزنید (Volumeهای دیتابیس/فایل‌ها حذف می‌شوند).

## ۵. تست‌های واقعی با PostgreSQL (پس از آماده شدن دیتابیس آزمایشی)
```powershell
npm run test:engines:pg      # Workflow/Assignment/SLA روی PostgreSQL واقعی
npm run test:payment:pg      # پرداخت (compose.stage34-payment-test.yaml را ببینید)
```
نیازمند `DATABASE_URL` دیتابیس **آزمایشی**؛ هرگز روی دیتابیس عملیاتی نزنید.

## ۶. بیلد و اجرا
```powershell
npm run build
npm run start
```

## ۷. تست جعبه‌سیاه HTTP (پس از `npm run start` یا `docker compose up`)
```powershell
node scripts/http-smoke.mjs http://127.0.0.1:3000
node scripts/http-smoke.mjs http://127.0.0.1:3000 --rate
```
شرح کامل: `docs/STAGE-36-FINAL-VERIFICATION-FA.md`. فایل `smoke-report.json` را در صورت FAIL بفرستید.
