# استقرار Docker برای ACMS Stage 24

این بسته سه سرویس را با Docker Compose اجرا می‌کند:

- `app`: برنامه Next.js در حالت Production و خروجی standalone
- `db`: PostgreSQL 16 با TLS داخلی و Volume پایدار
- `clamav`: ضدبدافزار ClamAV؛ شروع سرویس تا دریافت signatureها کامل نشود

پورت PostgreSQL و ClamAV به میزبان منتشر نمی‌شود. برنامه فقط روی `127.0.0.1:3000` میزبان در دسترس است تا Nginx/Caddy روی میزبان TLS عمومی را terminate کند. داده‌های PostgreSQL، کلید/گواهی TLS دیتابیس، signatureهای ClamAV و فایل‌های ACMS در Volumeهای مستقل نگه‌داری می‌شوند.

## آماده‌سازی روی ویندوز یا سرور Linux

در Windows PowerShell از ریشه پروژه این اسکریپت را اجرا کنید؛ برای هر متغیر، کلید تصادفی مستقل می‌سازد و از فایل‌های موجود محافظت می‌کند:

```powershell
.\scripts\prepare-docker-env.ps1
```

سپس `.env.production` را باز کنید و `APP_URL` را به دامنه HTTPS واقعی خود تغییر دهید. هرگز `.env` یا `.env.production` را commit یا داخل ZIP عمومی قرار ندهید.

اسکریپت در صورت وجود هرکدام از فایل‌های `.env` یا `.env.production` متوقف می‌شود تا کلیدهای قبلی تصادفاً بازنویسی نشوند.
## Build و اجرا

```bash
docker compose config
docker compose build --pull
docker compose up -d
docker compose ps
```

برای مشاهده لاگ‌ها:

```bash
docker compose logs -f --tail=200 app db clamav
```

وضعیت برنامه:

```bash
docker compose ps
docker compose exec app node -e "fetch('http://127.0.0.1:3000/api/health').then(async r=>{console.log(r.status, await r.text());process.exit(r.ok?0:1)}).catch(e=>{console.error(e);process.exit(1)})"
```

## دیتابیس و Migration — مانع فعلی Stage 24

در آرشیو Stage 24 هیچ `prisma/migrations/*/migration.sql` وجود ندارد. بنابراین این بسته عمداً Migration را هنگام start خودکار اجرا نمی‌کند و `prisma db push` نیز استفاده نمی‌شود.

پیش از راه‌اندازی عملیاتی باید baseline اولیه با Prisma CLI نسخه 5.22.0 روی دیتابیس آزمایشی خالی تولید، SQL آن بازبینی و سپس در `prisma/migrations` ثبت شود. روش و حفاظ‌های لازم در `docs/PRISMA_MIGRATIONS_FA.md` و `docs/POSTGRESQL_PORTABILITY_FA.md` آمده است. تا قبل از تکمیل این کار، برنامه ممکن است به دیتابیس وصل شود اما جداول ACMS وجود ندارند و قابلیت‌های کاربردی کار نمی‌کنند.

پس از commit شدن migrationهای بازبینی‌شده، آن‌ها را در یک پنجره انتشار کنترل‌شده اجرا کنید؛ هرگز اجرای Migration را به startup خودکار برنامه متصل نکنید.

## انتقال به سرور فردا

1. کد و فایل‌های Docker را به سرور منتقل کنید؛ فایل‌های `.env` را جداگانه و امن بسازید.
2. روی سرور همان نسخه را build کنید: `docker compose build --pull`.
3. اگر از این نصب محلی دیتابیس/فایل واقعی دارید، پیش از انتقال از PostgreSQL با `pg_dump` و از `storage` پشتیبان جداگانه بگیرید. Volumeها بخشی از ZIP نیستند.
4. روی سرور قبل از بازکردن ترافیک، `docker compose up -d` و Healthcheckها را تأیید کنید.
5. Nginx/Caddy را روی دامنه و TLS عمومی تنظیم کنید و upstream را به `http://127.0.0.1:3000` وصل کنید. در صورت استفاده از reverse proxy، مقدار `TRUSTED_PROXY_HOPS` را فقط مطابق تعداد proxyهای واقعی تنظیم کنید.
6. فایل‌های مدارک در `acms_storage` هستند و Backup دیتابیس به‌تنهایی آن‌ها را منتقل نمی‌کند.

## دستورات نگهداری

```bash
# توقف سرویس‌ها بدون حذف داده‌ها
docker compose down

# راه‌اندازی دوباره
docker compose up -d

# مشاهده حجم‌های پایدار
docker volume ls | grep acms

# وضعیت سرویس‌ها
docker compose ps
```

برای حذف کانتینرها از `docker compose down` استفاده کنید. از `docker compose down -v` استفاده نکنید؛ این فرمان Volumeهای دیتابیس و فایل‌ها را حذف می‌کند.

## محدودیت‌های تأیید

- این محیط به رجیستری npm دسترسی DNS نداشت؛ `package-lock.json` در آرشیو ورودی موجود نبود و تولید آن با `npm run lockfile:generate` به علت `EAI_AGAIN registry.npmjs.org` متوقف شد. Dockerfile در صورت نبود lockfile از `npm install` استفاده می‌کند؛ برای build کاملاً تکرارپذیر باید lockfile تولید و commit شود تا build بعدی از `npm ci` استفاده کند.
- Docker Engine در محیط ساخت این بسته در دسترس نبود؛ بنابراین build/run واقعی Docker و تست اتصال TLS/ClamAV انجام نشده است.
- Migration اولیه PostgreSQL هنوز در سورس موجود نیست؛ قبل از Production باید baseline طبق راهنمای Migration ساخته و بازبینی شود.
- TLS دیتابیس داخلی با گواهی self-signed برای شبکه خصوصی Compose فعال است (`sslmode=require`). برای دیتابیس Managed/خارج از Compose از CA معتبر و `sslmode=verify-full` استفاده کنید.
