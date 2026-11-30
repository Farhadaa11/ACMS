# راهنمای اعتبارسنجی Stage 23.16 در Staging

این راهنما فقط برای محیط آزمایشی است. از Connection String دیتابیس Production استفاده نکنید و هیچ فرمان Restore، Rechain یا Migration را روی دیتابیس اصلی اجرا نکنید.

## 1. نصب و اعتبارسنجی Prisma

```bash
npm ci
npm run db:generate:pg
npm run db:validate:pg
npm run test:infra
npm test
npm run build
```

تا وقتی `package-lock.json` بازبینی‌شده commit نشده، `npm ci` قابل استفاده نیست؛ ابتدا lockfile را در محیط دارای دسترسی رجیستری ایجاد و بازبینی کنید.

## 2. ClamAV آزمایشی

در staging:

```env
REQUIRE_AV=1
CLAMD_HOST=127.0.0.1
CLAMD_PORT=3310
```

پیش از استفاده، daemon را از همان میزبان برنامه در دسترس قرار دهید و handshake را بررسی کنید:

```bash
npm run check:antivirus
```

این فرمان فقط پاسخ PING/PONG را کنترل می‌کند. EICAR فقط در محیط آزمایشی و طبق سیاست امنیتی سازمان برای اثبات رد فایل آلوده استفاده شود. در Production، نبود daemon یا هر نتیجه‌ای غیر از `CLEAN` باید Upload را متوقف کند.

## 3. زنجیره Audit قدیمی

ابتدا Backup تازه تهیه و Verify کنید. سپس نوشتن برنامه را در staging متوقف کنید. فقط اگر بررسی زنجیره خطای hash نداشت و صرفاً legacy rows گزارش شد، می‌توانید بازسازی metadata را با تأیید دقیق مقصد اجرا کنید:

```bash
ACMS_ALLOW_AUDIT_RECHAIN=1 \
ACMS_AUDIT_RECHAIN_TARGET=disposable \
ACMS_AUDIT_SOURCE_FROZEN=1 \
ACMS_AUDIT_RECHAIN_BACKUP_VERIFIED=1 \
ACMS_AUDIT_LEGACY_ACCEPTED=1 \
ACMS_CONFIRM_AUDIT_RECHAIN_TARGET='host:5432/acms_staging' \
npm run db:audit:rechain:staging
```

این فرمان همهٔ `prevHash/hash`های AuditLog را در یک تراکنش بازسازی می‌کند. اگر زنجیرهٔ هش موجود خراب باشد، عملیات متوقف می‌شود و تاریخچهٔ مشکوک را دوباره امضا نمی‌کند.

## 4. Baseline و Migration

در Stage 23.16 هنوز Baseline واقعی تولید نشده است. ابتدا در کپی توسعه‌ای، با Prisma CLI 5.22.0:

```bash
ACMS_ALLOW_CREATE_PG_BASELINE=1 \
ACMS_PG_BASELINE_TARGET=disposable \
npm run db:baseline:pg
```

تمام SQL را دستی بازبینی کنید و در Git ثبت کنید. سپس فقط روی PostgreSQL staging خالی:

```bash
npm run db:preflight:pg
npm run db:migrate:pg
npm run db:status:pg
```

## 5. Backup و Restore

Backup:

```bash
npm run backup:pg
npm run backup:verify:pg -- storage/backups/<backup.pg.enc>
```

Restore فقط به دیتابیس کاملاً خالی و disposable:

```bash
ACMS_ALLOW_POSTGRES_RESTORE=1 \
ACMS_RESTORE_TARGET_KIND=disposable \
ACMS_CONFIRM_RESTORE_TARGET='host:5432/acms_restore_test' \
npm run backup:restore:pg -- storage/backups/<backup.pg.enc>
```

کلید `BACKUP_ENC_KEY` را در Secret Manager یا محیط محلی نگه دارید؛ هرگز آن را در چت یا Git قرار ندهید. Restore روی دیتابیس غیرخالی رد می‌شود.

## 6. انتقال داده SQLite به PostgreSQL

ابتدا Migrationهای مقصد باید کامل و موفق اعمال شده باشند. منبع SQLite را freeze کنید و Backup بگیرید. ابتدا dry-run:

```bash
SQLITE_SOURCE_URL='file:./dev.db' npm run db:generate:sqlite-source
SQLITE_SOURCE_URL='file:./dev.db' npm run db:migrate:sqlite-to-pg
```

فرمان execute فقط با همهٔ تأییدهای صریح و مقصد خالی/disposable مجاز است. قبل از اجرای آن، راهنمای `scripts/migrate-sqlite-to-postgres.ts` و گزارش Stage 23.16 را بخوانید.

## 7. نتیجهٔ لازم پیش از Release

- `npm run test:infra`, `npm test`, `npm run build` همگی موفق.
- Prisma validate/generate موفق.
- تمام Migrationها در Git و وضعیت Prisma `up to date`.
- Restore واقعی در دیتابیس خالی موفق.
- شمارش مدل‌ها و Foreign Keyها بین مبدأ و مقصد یکسان/معتبر.
- تست چند process برای Audit موفق.
- تست ClamAV واقعی و کنترل SSRF در staging موفق.
- بازبینی مستقل امنیتی انجام شده.
