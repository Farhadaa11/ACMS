# معماری قابل‌انتقال PostgreSQL برای ACMS

## هدف و مرز معماری

ACMS از Prisma 5.22.0 و PostgreSQL استاندارد استفاده می‌کند. Neon فقط یک نمونه از سرویس‌دهنده‌هاست؛ در کد برنامه، schema و اسکریپت‌های مهاجرت نباید نام میزبان، دامنه یا قابلیت اختصاصی Neon وجود داشته باشد. جابه‌جایی بین سرویس‌دهنده‌ها باید با تغییر متغیرهای محیطی انجام شود.

این نسخه همچنان schema قدیمی SQLite را برای مسیر سازگاری/دمو نگه می‌دارد، اما مسیر پیش‌فرض توسعه، Build و Production اکنون PostgreSQL است. دستورات SQLite فقط با انتخاب صریح `--provider=sqlite` یا `setup:sqlite` اجرا می‌شوند.

## ۱. اتصال و Connection String

- `DATABASE_URL`: اتصال runtime برنامه و Prisma Client. می‌تواند endpoint مستقیم یا connection pooler باشد.
- `DIRECT_URL`: اختیاری؛ فقط زمانی تنظیم شود که سرویس‌دهنده endpoint مستقیم جداگانه‌ای برای Prisma CLI و Migration ارائه می‌دهد. اگر خالی باشد، ابزارهای ACMS آن را برابر `DATABASE_URL` قرار می‌دهند.
- Prisma 5.22.0 از `directUrl` در datasource پشتیبانی می‌کند؛ این قابلیت Prisma است، نه وابستگی به Neon.
- برای اتصال pooled، `DATABASE_URL` را روی pooler و `DIRECT_URL` را روی endpoint مستقیم همان دیتابیس بگذارید. هر دو باید به یک database/schema اشاره کنند.
- برای PostgreSQL معمولی بدون pooler، فقط `DATABASE_URL` کافی است.
- `sslmode=require` حداقل TLS را فعال می‌کند؛ در صورت پشتیبانی CA و hostname معتبر، `verify-full` گزینهٔ سخت‌گیرانه‌تری است. برای گواهی خصوصی، `sslrootcert` را در query string قرار دهید. در Production مقدار `sslmode=disable` یا نبودن sslmode رد می‌شود.
- هیچ Connection String، رمز، گواهی خصوصی یا کلید رمزنگاری را در Git یا پیام گفتگو قرار ندهید.

نمونهٔ عمومی (مقادیر ساختگی):

```dotenv
DATABASE_URL="postgresql://ACMS_USER:URL_ENCODED_PASSWORD@db.example.net:5432/acms?schema=public&sslmode=require&connect_timeout=15"
# Optional; required only when runtime URL is pooled:
DIRECT_URL="postgresql://ACMS_USER:URL_ENCODED_PASSWORD@db.example.net:5432/acms?schema=public&sslmode=require&connect_timeout=15"
ACMS_DB_PROVIDER="postgresql"
```

اگر رمز شامل `@`, `:`, `/`, `#`, `%` یا نویسه‌های رزروشده است، باید URL-encode شود. بهتر است رشتهٔ آماده را از پنل سرویس‌دهنده کپی کنید.

## ۲. محیط‌های مستقل

فایل‌های نمونه در ریشه پروژه:

- `.env.development.example`
- `.env.test.example`
- `.env.staging.example`
- `.env.production.example`

برای هر محیط، فایل نمونه را به فایل محلی ignored مانند `.env.development.local` یا `.env.staging.local` کپی و مقدارهای واقعی را در آن تنظیم کنید. برای انتخاب فایل staging، متغیر `ACMS_ENVIRONMENT=staging` را در محیط اجرای فرایند تنظیم کنید؛ برای production مقدار `ACMS_ENVIRONMENT=production` باشد. متغیرهایی که در پنل هاست/CI تزریق می‌شوند بر فایل محلی اولویت دارند.

هر محیط باید دیتابیس مستقل داشته باشد. دیتابیس Test و Staging باید جدا از Production و فاقد دادهٔ واقعی شهروندان باشد. از یک URL مشترک برای Test و Production استفاده نکنید.

## ۳. Migrationهای نسخه‌بندی‌شده و دائمی

Migrationها قرارداد تغییر schema هستند و باید همراه سورس در Git نگهداری شوند؛ جزئیات فرمان‌ها در `docs/PRISMA_MIGRATIONS_FA.md` آمده است:

1. اولین Migration باید یک‌بار از `prisma/schema.postgres.prisma` با Prisma CLI دقیقاً نسخهٔ 5.22.0 تولید شود.
2. فایل `prisma/migrations/migration_lock.toml` و تمام پوشه‌های زمان‌دار حاوی `migration.sql` را commit کنید.
3. بعد از آن، برای هر تغییر schema در محیط Development یک Migration جدید بسازید؛ Migration قدیمی را ویرایش یا بازتولید نکنید. نمونه: `ACMS_ALLOW_CREATE_PG_MIGRATION=1 npm run db:migration:create -- --name add_service_field`.
4. `prisma migrate deploy` فقط Migrationهای ثبت‌نشده را اجرا می‌کند. اجرای موفق Migration در جدول `_prisma_migrations` ثبت می‌شود.
5. `npm run db:preflight:pg` پیش از deploy، مقصد واقعی را از `DIRECT_URL` شناسایی می‌کند، وضعیت جدول‌ها و تاریخچه را می‌خواند، Migrationهای اعمال‌نشده را فهرست می‌کند و اگر دیتابیس جدول داشته باشد ولی تاریخچهٔ Migration نداشته باشد، متوقف می‌شود.
6. Migrationهایی که احتمال حذف جدول/ستون/constraint، truncate، delete یا تغییر نوع ستون دارند، بدون تأیید صریح و شناسه دقیق مقصد اجرا نمی‌شوند.
7. از `prisma db push` برای Staging/Production استفاده نکنید؛ `db:push` قدیمی فقط برای schema SQLite نگه داشته شده است.

### ساخت Migration اولیه

در این آرشیو، Migration SQL واقعی وجود ندارد. پس از نصب وابستگی‌ها، یک دیتابیس PostgreSQL آزمایشی و خالی انتخاب کنید و فقط SQL را تولید کنید:

```bash
ACMS_ALLOW_CREATE_PG_BASELINE=1 \
ACMS_PG_BASELINE_TARGET=disposable \
npm run db:baseline:pg
```

در PowerShell:

```powershell
$env:ACMS_ALLOW_CREATE_PG_BASELINE='1'
$env:ACMS_PG_BASELINE_TARGET='disposable'
npm run db:baseline:pg
```

این دستور با `prisma migrate diff --from-empty` فایل می‌سازد و به دیتابیس وصل نمی‌شود. SQL تولیدشده را کامل بازبینی کنید و فقط پس از بررسی commit کنید. اجرای Migration روی دیتابیس خالی یک عملیات تغییردهنده است و باید مقصد آزمایشی صریحاً تأیید شده باشد.

### دیتابیس موجود بدون `_prisma_migrations`

Migration اولیه شامل `CREATE TABLE` است و نباید روی دیتابیسی که جدول‌های ACMS را دارد اجرا شود. ابتدا از دیتابیس Backup بگیرید، سپس اختلاف schema موجود با datamodel را با `prisma migrate diff --from-url ... --to-schema-datamodel ...` در یک محیط اپراتوری کنترل‌شده بررسی کنید. فقط اگر diff هیچ DDL لازم برای تغییر schema نشان نداد و ساختار/ایندکس‌ها/روابط دقیقاً منطبق بود، اپراتور دیتابیس می‌تواند Migration اولیه را با `prisma migrate resolve --applied <migration-name> --schema prisma/schema.postgres.prisma` به‌عنوان اعمال‌شده ثبت کند. این دستور metadata تاریخچه را تغییر می‌دهد، نه جدول‌ها یا داده‌های ACMS؛ بااین‌حال روی Production فقط پس از Backup، تطبیق کامل و تأیید صریح اجرا شود. Connection String را در history شل یا log چاپ نکنید. برای انتقال بعدی، وجود `_prisma_migrations` در Backup ضروری است؛ اگر این تاریخچه روی مبدأ ساخته نشده باشد، ابتدا باید baseline را روی مبدأ موجود ثبت کنید تا همراه Backup به مقصد منتقل شود.

## ۴. دستورات روزمره

```bash
# نصب وابستگی‌ها؛ بار اول npm install می‌سازد package-lock.json
npm install

# بعد از بازبینی و commit شدن package-lock.json، نصب قابل تکرار
npm ci

# تولید Prisma Client برای PostgreSQL و اعتبارسنجی schema
npm run db:generate:pg
npm run db:validate:pg

# اتصال فقط خواندنی SELECT 1 از DATABASE_URL
npm run db:check:pg

# مشاهده مقصد، جدول‌ها و تاریخچه بدون نوشتن
npm run db:preflight:pg
npm run db:status:pg

# اعمال Migrationهای باقی‌مانده پس از preflight و بازبینی SQL
npm run db:migrate:pg

# اجرا و Build بدون Docker
npm run dev
npm run build
npm start
```

Migrationها هنگام Start برنامه به‌طور خودکار اجرا نمی‌شوند؛ آن‌ها را به‌عنوان مرحلهٔ کنترل‌شدهٔ انتشار اجرا کنید.

## ۵. انتقال کامل از Neon یا هر PostgreSQL به سرور جدید

برای انتقال کامل، از logical data copy دستی استفاده نکنید؛ از ابزارهای استاندارد PostgreSQL استفاده کنید:

1. نسخهٔ PostgreSQL مقصد را با مبدأ یکسان یا جدیدتر و سازگار انتخاب کنید؛ ابتدا انتقال آزمایشی انجام دهید.
2. دیتابیس مقصد را بسازید، اما جدول‌های ACMS را از قبل نسازید.
3. اگر مبدأ هنوز `_prisma_migrations` ندارد، ابتدا baseline را طبق بخش دیتابیس موجود و فقط پس از تطبیق کامل/تأیید ثبت کنید. سپس از مبدأ Backup با فرمت custom بگیرید (`pg_dump --format=custom --no-owner --no-privileges`). ابزارهای `pg_dump` و `pg_restore` باید روی سیستم اپراتور/سرور موجود باشند؛ Docker لازم نیست.
4. پیش از Cutover، Backup را روی یک دیتابیس خالی staging مقصد Restore کنید. اسکریپت `backup:restore:pg` تنها در صورت خالی بودن مقصد و تأیید دقیق host/port/database اجازه Restore می‌دهد و هیچ `--clean` یا `DROP` اجرا نمی‌کند.
5. پس از Restore، تعداد رکوردهای تمام ۵۱ مدل و تعریف/وضعیت اعتبارسنجی Foreign Keyها را با مبدأ مقایسه کنید. ابزار read-only زیر این دو گروه را خودکار مقایسه می‌کند؛ URLها را در secret environment محلی قرار دهید، نه در command history یا Git:

```bash
npm run db:compare:pg
```

متغیرهای `ACMS_SOURCE_DATABASE_URL` و `ACMS_TARGET_DATABASE_URL` باید در محیط اجرا به Connection String مستقیم مبدأ و مقصد تنظیم شده باشند. این مقایسه تعداد ردیف‌ها و تعریف Foreign Keyها را بررسی می‌کند، اما checksum محتوای هر رکورد یا فایل‌های خارج دیتابیس را جایگزین نمی‌کند. `pg_restore` ساختار، داده‌ها، constraintها و sequenceها را از آرشیو منتقل می‌کند.
6. برنامه را روی مقصد staging اجرا کنید؛ ورود، نقش‌ها، جست‌وجو، ثبت درخواست، پرداخت، نوبت‌دهی، بارگذاری اسناد، اعلان‌ها و گزارش‌ها را بررسی کنید.
7. برای Cutover بدون از دست‌رفتن داده، نوشتن روی مبدأ را متوقف کنید، cron/workerها را pause کنید، Backup نهایی بگیرید، Restore نهایی را انجام دهید و سپس `DATABASE_URL` و در صورت نیاز `DIRECT_URL` را در تنظیمات محیطی برنامه تغییر دهید. هم‌زمان روی دو دیتابیس ننویسید.
8. Health check و بررسی عملیاتی را انجام دهید. مبدأ را تا پایان دورهٔ اطمینان read-only و به‌عنوان rollback نگه دارید.

این روش به maintenance window نیاز دارد. برای انتقال بدون توقف باید replication/logical replication جداگانه طراحی و آزمایش شود؛ این پروژه به‌صورت پیش‌فرض dual-write یا replication خودکار ندارد.

## ۶. Backup و Restore

- Backup PostgreSQL در برنامه با `pg_dump` فرمت custom می‌گیرد و خروجی را با `BACKUP_ENC_KEY` رمز می‌کند. روی میزبان برنامه باید `pg_dump` نصب باشد؛ در صورت نیاز `PG_DUMP_BIN` را تنظیم کنید.
- برای بررسی آرشیو رمز‌شده:

```bash
BACKUP_ENC_KEY="$BACKUP_ENC_KEY" npm run backup:pg
BACKUP_ENC_KEY="$BACKUP_ENC_KEY" npm run backup:verify:pg -- storage/backups/<backup.pg.enc>
```

- Restore به دیتابیس تازه و خالی، فقط در محیط disposable:

```bash
ACMS_ALLOW_POSTGRES_RESTORE=1 \
ACMS_RESTORE_TARGET_KIND=disposable \
ACMS_CONFIRM_RESTORE_TARGET="db.example.net:5432/acms_restore" \
BACKUP_ENC_KEY="$BACKUP_ENC_KEY" \
npm run backup:restore:pg -- storage/backups/<backup>.db.enc
```

`ACMS_CONFIRM_RESTORE_TARGET` باید دقیقاً با `host:port/database` مقصد واقعی برابر باشد. Restore روی دیتابیس غیرخالی رد می‌شود. Restore در این اسکریپت برای Production فعال نشده است؛ برای بازیابی Production، runbook مستقل، توقف سرویس، Backup پیش از Restore و تأیید صریح لازم است.

کلید `BACKUP_ENC_KEY` را جدا از `DOC_ENC_KEY` نگه دارید و در مخزن یا آرشیو ZIP قرار ندهید. Backup رمز‌شده را در محل جداگانه و با retention مشخص نگه دارید و Restore را دوره‌ای در محیط آزمایشی تمرین کنید.

## ۷. هاست ایران یا خارج

فرقی در کد ACMS ندارد: فقط Connection String مقصد را در Environment Variables همان سرویس قرار دهید. از سرور واقعی برنامه، DNS، firewall، خروجی TCP به پورت PostgreSQL، TLS و اعتبار CA را آزمایش کنید. اگر سرور ایران به دیتابیس خارجی دسترسی پایدار ندارد، دیتابیس PostgreSQL را در همان شبکه/میزبان مقصد مستقر کنید و با همان فرایند `pg_dump`/`pg_restore` انتقال دهید. هیچ وابستگی به hostname یا API اختصاصی Neon وجود ندارد.

## ۸. محدودیت‌های این نسخه

- در سورس Stage 23.14 هیچ پوشهٔ `prisma/migrations` و هیچ `migration.sql` وجود نداشت. بنابراین Migration اولیه در این محیط ساخته نشده است؛ فایل SQL را حدس نزده‌ایم.
- `package-lock.json` و `node_modules` در ورودی وجود نداشتند. نصب Prisma CLI و اجرای `prisma validate/generate`, Build و تست end-to-end تا فراهم‌شدن رجیستری npm و lockfile قابل تأیید نیست.
- هیچ اتصال واقعی، Migration یا Restore روی Neon/Production یا سرور دیگری اجرا نشده است.
- تست‌های واحد و اسکریپت‌های preflight، سیاست‌های حفاظتی را می‌آزمایند؛ آن‌ها جایگزین آزمون واقعی روی PostgreSQL staging نیستند.
