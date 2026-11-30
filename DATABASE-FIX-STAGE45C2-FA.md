# اصلاح ریشه‌ای انتخاب Provider دیتابیس — ACMS (مرحله 45C2)

## علت ریشه‌ای
1. `scripts/generate-prisma.mjs` در نبود `ACMS_DB_PROVIDER` بی‌صدا `postgresql` را انتخاب می‌کرد و آدرس PostgreSQL را اجباری می‌کرد (همان خطای `DATABASE_URL is required for PostgreSQL Prisma Client generation.`).
2. `scripts/run-next.mjs` از `loadPostgresEnv()` استفاده می‌کرد که `ACMS_DB_PROVIDER` را در نبود مقدار، به‌زور `postgresql` می‌کرد؛ یعنی Runtime می‌توانست با Providerی غیر از Providerِ تولیدشدهٔ Prisma Client اجرا شود.
3. هیچ بررسی تعارض بین `ACMS_DB_PROVIDER` و نوع `DATABASE_URL` وجود نداشت.
4. نکتهٔ محیطی: مقادیر موجود در Shell بر `.env` اولویت دارند. اگر در همان PowerShell قبلاً `$env:ACMS_DB_PROVIDER='postgresql'` ست شده باشد (مثلاً توسط `scripts/local-verify.ps1`)، فایل `.env` آن را override نمی‌کند.

## اصلاح
- فایل جدید `scripts/db-provider.mjs`: تنها منبع تصمیم Provider.
  اولویت: آرگومان CLI ← `ACMS_DB_PROVIDER` ← نوع `DATABASE_URL` (`file:` = sqlite، `postgres(ql)://` = postgresql) ← خطای واضح (بدون پیش‌فرض پنهان).
  تعارض (sqlite با URL پستگرس یا برعکس) خطای واضح می‌دهد.
- `generate-prisma.mjs` و `run-next.mjs` هر دو از همین ماژول استفاده می‌کنند، پس Client و Runtime همیشه هم‌Provider هستند.
- SQLite هیچ‌وقت `DATABASE_URL` از نوع PostgreSQL نمی‌خواهد؛ `DIRECT_URL` فقط برای PostgreSQL ست می‌شود.
- مسیرهای PostgreSQL (`build`, `db:*:pg`, `dev:pg`) بدون تغییر ماندند.
- تست جدید: `tests/db-provider.test.mjs`. فایل نمونه: `.env.sqlite.example`.
- هیچ دیتابیس یا داده‌ای حذف/Reset نشده است.

## اجرا با SQLite (PowerShell)
```powershell
Copy-Item .env.sqlite.example .env      # اگر .env دارید، فقط این دو خط را در آن بگذارید
Remove-Item Env:ACMS_DB_PROVIDER -ErrorAction SilentlyContinue
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
npm install
npm run db:push
npm run db:seed
npm run dev
```
## اجرا با PostgreSQL
در `.env`: `ACMS_DB_PROVIDER="postgresql"` و `DATABASE_URL="postgresql://..."` سپس `npm run dev:pg`.
