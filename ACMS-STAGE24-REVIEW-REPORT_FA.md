# گزارش بازبینی فنی و امنیتی ACMS — Stage 24

**تاریخ بررسی:** ۱۸ نوامبر ۲۰۲۶  
**مبنای بررسی:** `ACMS-stage24-patched.zip` (۱٬۷۳۲٬۵۵۷ بایت)  
**روش:** بازبینی ایستای سورس، اسکریپت‌های راه‌اندازی و امنیت، Prisma schemas، SQLهای PostgreSQL، مسیرهای API حساس، و اجرای تست‌های مستقل `.mjs` در محیط بررسی.

> این گزارش نتیجهٔ بررسی همین آرشیو است. خروجی‌هایی که کاربر قبلاً از پوشهٔ Windows خود فرستاده (از جمله Build موفق) شواهد جداگانه‌اند و به‌عنوان اجرای مجدد این آرشیو در محیط فعلی محسوب نشده‌اند.

## ۱. خلاصه مدیریتی

**وضعیت: برای توسعه و آزمایش Staging مناسب؛ برای Production و اطلاعات واقعی هویتی تأیید نشده است.**

نقاط مثبت مشاهده‌شده:

- احراز هویت JWT با کوکی HttpOnly، بررسی مجدد کاربر فعال و `sessionVersion` از دیتابیس.
- نقش‌ها و دامنهٔ دسترسی شعب/بخش در `lib/rbac-core.ts` و `lib/access.ts` متمرکز شده‌اند؛ دامنهٔ IT و پشتیبانی در منطق پرونده‌ها `NONE` است.
- اسناد در مسیر خارج از `public` ذخیره و با AES-256-GCM رمز می‌شوند؛ نام ذخیره‌سازی تصادفی است.
- آپلود مدارک سقف ۵ مگابایت، بررسی امضای فایل، کنترل پسوند/MIME، محدودیت صفحات PDF، بازکدگذاری تصاویر و اسکن ClamAV دارد.
- MFA کارکنان دارای توکن مرحله‌ای کوتاه‌عمر، راز رمز‌شده، جلوگیری از replay کد TOTP و کد بازیابی یک‌بارمصرف است.
- عملیات رزرو نوبت در تراکنش Serializable و با retry تعارض پیاده شده است.
- بکاپ PostgreSQL به‌صورت stream و AES-256-GCM رمز می‌شود؛ Restore به تأیید صریح و دیتابیس خالی محدود شده است.
- درخواست‌های رسانهٔ خارجی از DNS pinning و رد redirect استفاده می‌کنند.

موانع اصلی:

1. نبود `package-lock.json`؛ نصب قابل‌بازتولید و `npm ci` ممکن نیست.
2. نبود `prisma/migrations`؛ دستور deploy مهاجرت نمی‌تواند schema را روی دیتابیس جدید ایجاد کند تا baseline تولید و بازبینی شود.
3. نبود PostgreSQL واقعی و اجرای Migration/SQL constraintها در این بررسی.
4. نبود اجرای ClamAV واقعی، EICAR، Backup/Restore کامل و مقایسهٔ مستقل دیتابیس مبدأ/مقصد.
5. CSP کامل هنوز Report-Only است و `unsafe-inline`/`unsafe-eval` در سیاست پیشنهادی وجود دارد.
6. وابستگی‌ها و `npm audit` در این بررسی کامل نشدند؛ نصب npm در محیط بررسی پس از ۱۲۰ ثانیه timeout شد.

## ۲. یافته‌ها و اولویت

| شناسه | شدت | محل | یافته | اقدام لازم |
|---|---|---|---|---|
| ACMS-001 | بحرانی برای Release | ریشه پروژه | `package-lock.json` وجود ندارد؛ نسخه‌های دارای بازه در `package.json` ممکن است در نصب‌های مختلف متفاوت حل شوند. | تولید lockfile با npm registry در محیط شبکه‌دار، اعتبارسنجی SRI و root metadata، سپس `npm ci` پاک و commit آن. |
| ACMS-002 | بحرانی برای Release | `prisma/migrations/` | پوشه/تاریخچه Migration وجود ندارد. `db:migrate:pg deploy` بدون migration اعمال‌پذیر schema جدید را ایجاد نمی‌کند. | تولید baseline فقط از schema PostgreSQL روی کپی توسعه، بازبینی کامل SQL، اعمال روی دیتابیس خالی Staging و ثبت checksum/status. هرگز baseline را کورکورانه روی دیتابیس دارای داده اجرا نکنید. |
| ACMS-003 | بالا | `middleware.ts` | سیاست CSP کامل به‌صورت `Content-Security-Policy-Report-Only` تنظیم شده؛ CSP اجباری فقط `object-src`، `base-uri`، `form-action` و `frame-ancestors` را پوشش می‌دهد. سیاست کامل شامل `unsafe-inline` و `unsafe-eval` است. | جمع‌آوری گزارش واقعی، حذف inline/eval با nonce/hash متناسب با Next.js، آزمون تمام مسیرها و سپس فعال‌سازی تدریجی `CSP_ENFORCE=1`. فعال‌سازی فوری بدون آزمون ممکن است UI را بشکند. |
| ACMS-004 | بالا | `app/api/documents/route.ts` | تعیین `version` با الگوی «خواندن آخرین نسخه سپس درج» و سقف ۴۰ مدرک با count جداگانه انجام می‌شود؛ تراکنش Serializable و قید یکتای `(requestId, category, version)` دیده نشد. بارگذاری هم‌زمان می‌تواند نسخهٔ تکراری یا عبور از سقف ایجاد کند. | انتقال شمارش، محاسبه نسخه و درج رکورد به تراکنش Serializable با retry؛ افزودن قید یکتای دیتابیس پس از بررسی داده‌های تکراری و Migration کنترل‌شده. فایل رمز‌شده در صورت شکست تراکنش باید پاک شود. |
| ACMS-005 | متوسط | `app/api/health/route.ts` | endpoint عمومی، وضعیت جداگانهٔ DB و مسیرهای backup/document را برمی‌گرداند. این جزئیات برای مانیتور عمومی بیش از حد است. | پاسخ عمومی را به وضعیت کلی محدود کنید؛ جزئیات آمادگی را پشت شبکه داخلی/توکن مانیتورینگ قرار دهید. پیش از تغییر، مصرف‌کننده‌های health probe بررسی شوند. |
| ACMS-006 | بالا | `middleware.ts` و `lib/csrf-core.ts` | درخواست تغییردهنده بدون `Origin` مجاز می‌شود تا کلاینت‌های غیرمرورگری کار کنند. این رفتار باید همراه با مدل احراز هویت هر endpoint بازبینی شود؛ callback درگاه و cron هم نیاز به استثناهای مشخص دارند. | برای endpointهای نشست‌محور، Origin/Fetch Metadata را fail-closed کنید؛ استثناهای server-to-server را بر اساس امضای callback یا Bearer مجزا و محدود نگه دارید. تغییر سراسری بدون تفکیک مسیرها توصیه نمی‌شود. |
| ACMS-007 | متوسط | `README.md` | مستندات قبلی نسخه Next.js 14 و Stage 23.17 را ذکر می‌کردند، در حالی که `package.json` نسخه Next 15.5.29 را مشخص می‌کند. | سربرگ README اصلاح شد؛ بخش‌های تاریخی و ادعاهای قابلیت هنوز باید با نسخه فعلی تطبیق داده شوند. |
| ACMS-008 | بالا، آزمون‌نشده | `prisma/postgres-constraints/002_calendar_integrity.sql` | trigger ظرفیت با `SELECT ... FOR UPDATE` سپس شمارش رزروها طراحی شده است. رفتار آن در چند تراکنش هم‌زمان با سطح isolation واقعی PostgreSQL باید آزموده شود؛ تست متنی SQL اثبات‌کنندهٔ عدم overbooking نیست. | تست رقابت واقعی روی PostgreSQL با چند اتصال مستقل، ظرفیت ۱ و ظرفیت N، تراکنش‌های READ COMMITTED و SERIALIZABLE؛ در صورت نیاز استفاده از advisory lock یا الگوی قفل/شمارش با isolation تضمین‌شده. |
| ACMS-009 | بالا، آزمون‌نشده | `lib/docs.ts`, `lib/media.ts`, `scripts/backup-postgres.ts`, `scripts/restore-postgres-backup.ts` | کنترل رمزنگاری و AV در سورس وجود دارد، اما اجرای واقعی روی فایل EICAR، قطع اتصال ClamAV، دستکاری ciphertext، خرابی backup و restore عملیاتی در این محیط انجام نشد. | اجرای ماتریس آزمون در Staging و ثبت شواهد؛ نگه‌داری کلید Backup جدا از فایل Backup و آزمون دوره‌ای بازیابی. |
| ACMS-010 | متوسط | کل پروژه | هشدارهای lint و کیفیت کد، بدهی فنی UI و وابستگی‌های React/Next هنوز به‌طور کامل ارزیابی نشده‌اند. | پس از نصب قطعی، `npm run lint`، `npm audit` و بررسی دستی تمام هشدارهای security-sensitive. |

## ۳. نسخه‌های چارچوب و advisories

- آرشیو `next` و `eslint-config-next` را روی `15.5.29` pin کرده است. advisory منتشرشده برای SSRF در Server Actions نسخه‌های Next `<15.5.21` را متأثر و `15.5.21` را اصلاح‌شده اعلام می‌کند؛ بنابراین نسخهٔ موجود از محدودهٔ همان advisory خارج است. این موضوع جایگزین `npm audit` و بررسی advisories بعدی نیست.
- انتشار امنیتی Next.js در ۷ مه ۲۰۲۶ مجموعه‌ای از advisories در middleware/proxy، DoS، SSRF، cache poisoning و XSS را شرح داده و برای شاخهٔ 15.x نسخهٔ اصلاح‌شدهٔ 15.5.18 را مشخص کرده است. نسخهٔ 15.5.29 بالاتر است.
- `Prisma` و `@prisma/client` هر دو روی `5.22.0` pin شده‌اند؛ schema PostgreSQL از `DATABASE_URL` برای runtime و `DIRECT_URL` برای CLI/migration استفاده می‌کند. در صورت pooler، مسیر مستقیم برای migration/pg_dump باید تنظیم و تست شود.

## ۴. شواهد اجرای همین بررسی

| آزمون | نتیجه | توضیح |
|---|---:|---|
| `node scripts/final-readiness.mjs` | خروج ۰؛ ۳ هشدار | اسکریپت static readiness، وجود ۵۴ مدل و نبود lockfile/migrations/node_modules را گزارش کرد. |
| مجموعه تست‌های مستقل `.mjs` | ۱۰۷/۱۰۷ موفق | شامل production-env، backup-stream، migration-safety، schema-core، calendar SQL، run-bin، audit guard و ClamAV health-core. |
| `npm install --ignore-scripts --no-audit --no-fund` | timeout پس از ۱۲۰ ثانیه | lockfile تولید نشد؛ به همین دلیل npm test، tsc، lint، npm audit و build از همین آرشیو در محیط بررسی قابل اجرا نبودند. |
| PostgreSQL / ClamAV / مرورگر | اجرا نشد | سرویس و زیرساخت واقعی در این محیط فراهم نبود. |

**توجه:** ۱۰۷ تست فوق عمدتاً هسته‌های مستقل و تست‌های `.mjs` هستند؛ آن‌ها را نباید با کل `npm test` (که TypeScript و وابستگی‌های نصب‌شده می‌خواهد) یکی دانست.

## ۵. بررسی اجزای امنیتی

### احراز هویت و نشست

`lib/auth.ts` بعد از اعتبارسنجی JWT، کاربر و `sessionVersion` را از دیتابیس می‌خواند و نقش را از claim توکن نمی‌پذیرد؛ این طراحی مثبت است. کوکی HttpOnly و SameSite=Lax است. باید در استقرار پشت proxy، HTTPS و تنظیم `secure` واقعی بررسی شود.

### مجوزها و جداسازی شعب

`lib/rbac-core.ts` نقش‌ها و مجوزها را تعریف می‌کند و `roleScope` برای IT، پشتیبانی و شهروند دامنهٔ پرونده‌ای `NONE` دارد. `accessibleRequest` دسترسی شهروند را به پروندهٔ خودش محدود می‌کند و Finance را از اسناد پرونده منع می‌کند. با این حال، این بازبینی ایستا جایگزین آزمون IDOR بین دو شعبه و دو حساب واقعی نیست.

### مدارک هویتی

ذخیره خارج از `public`، رمزنگاری AES-256-GCM، شناسه ذخیره‌سازی تصادفی و خواندن از مسیر API کنترل‌شده مشاهده شد. آزمون بازیابی کلید، rotation، از دست رفتن کلید، backup فایل‌های رمز‌شده و ACL ویندوز/لینوکس هنوز لازم است.

### آپلود

سورس به‌درستی به Content-Type ارسالی اعتماد کامل نمی‌کند و signature/extension/size را کنترل می‌کند. تصاویر با Sharp بازکدگذاری می‌شوند و SVG پذیرفته نمی‌شود. PDFها محدودیت اندازه/صفحه و رد محتوای فعال دارند؛ parser دست‌ساز PDF را نباید جایگزین parser امنیتی کامل یا sandbox دانست. اسکن ClamAV در Production fail-closed تعریف شده است.

### PWA و امنیت مرورگر

هدرهای امنیتی پایه وجود دارند؛ اما CSP کامل هنوز enforce نشده است. آزمون Cache Storage، دادهٔ شخصی در cache، logout در حالت آفلاین، Service Worker update و نصب روی Android/iOS باید دستی انجام شود.

## ۶. برنامه اصلاح و تأیید

### فاز A — آماده‌سازی قابل‌بازتولید

1. تولید و بازبینی `package-lock.json` با registry سالم.
2. `npm ci` در محیط پاک.
3. `npm audit` بدون `--force`؛ بررسی هر آسیب‌پذیری و سازگاری نسخه‌ها.
4. `npx tsc --noEmit`، `npm run lint`، `npm test`، `npm run test:infra` و `npm run build`.
5. ثبت نسخه Node/npm و کد خروج هر دستور.

### فاز B — PostgreSQL Staging

1. ساخت baseline از `prisma/schema.postgres.prisma` روی محیط توسعه و بازبینی SQL.
2. اعمال baseline فقط روی دیتابیس خالی و دورریختنی.
3. اعمال `001_calendar_uniqueness.sql` و `002_calendar_integrity.sql`.
4. اجرای `db:check:structure:pg` و `db:check:orphans:pg`.
5. آزمون رزرو هم‌زمان، ثبت تعطیلی هم‌زمان، نسخه‌بندی مدارک و محدودیت ظرفیت با اتصال‌های واقعی.

### فاز C — امنیت پویا

1. IDOR و دسترسی cross-branch برای تمام endpointهای حساس.
2. CSRF روی APIهای نشست‌محور و بررسی callback درگاه.
3. XSS، SSRF، rate-limit، brute-force و replay MFA.
4. EICAR و قطع/timeout ClamAV.
5. Backup → verify → restore روی دیتابیس جدید خالی و مقایسهٔ مستقل تعداد رکوردها/FKها.
6. CSP report collection و nonce rollout.

### فاز D — پذیرش عملیاتی

1. تست کامل گردش‌کار کنسولی و مالی.
2. تست PWA و RTL روی Chrome Android و Safari iOS از HTTPS.
3. مانیتورینگ، هشدار Backup، retention، بازیابی اضطراری و ثبت رویدادهای ممیزی.
4. بررسی محل مجاز نگه‌داری داده‌های هویتی و مجوزهای سازمانی پیش از بارگذاری داده واقعی.

## ۷. منابع فنی بررسی‌شده

- Next.js — May 2026 Security Release: https://vercel.com/changelog/next-js-may-2026-security-release
- Next.js GHSA-89xv-2m56-2m9x: https://github.com/vercel/next.js/security/advisories/GHSA-89xv-2m56-2m9x
- Next.js Authentication guidance: https://nextjs.org/docs/15/pages/guides/authentication
- OWASP File Upload Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- Prisma PostgreSQL connection pooling: https://www.prisma.io/docs/postgres/database/connection-pooling
- Prisma database connection guidance: https://www.prisma.io/docs/postgres/database/connecting-to-your-database

---

**نتیجه نهایی:** این آرشیو نسبت به یک MVP ساده، لایه‌های امنیتی و عملیاتی قابل‌توجهی دارد؛ اما به‌دلیل نبود lockfile و migration baseline و نبود آزمون زیرساخت واقعی، هنوز نمی‌توان آن را نسخهٔ Production دانست. تا تکمیل Release Gateها، اطلاعات واقعی شهروندان وارد سامانه نشود.
