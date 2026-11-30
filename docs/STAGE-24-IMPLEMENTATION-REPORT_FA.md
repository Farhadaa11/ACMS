# گزارش مرحلهٔ ۲۴ — اجرای وظیفه بر پایهٔ ممیزی (محیط بدون شبکه)

## محدودیت محیط (مهم)
شبکه غیرفعال بود: `npm install`، `package-lock.json`، `prisma validate/generate`، `tsc`، `lint`، `next build`، PostgreSQL، مرورگر واقعی و دستگاه واقعی **در دسترس نبودند و اجرا نشدند**. پشتیبان نسخهٔ اصلی پیش از تغییر گرفته شد (`acms-backup-orig`، خارج از ZIP).

## فهرست فایل‌های تغییرکرده/جدید
- جدید: `prisma/postgres-constraints/001_calendar_uniqueness.sql`
- تغییر: `app/api/admin/holidays/route.ts` (۴۰۹ هنگام برخورد قید یکتا P2002)
- تغییر: `app/api/admin/appointment-slots/route.ts` (ساخت تک‌به‌تک، نادیده‌گرفتن P2002؛ بدون `skipDuplicates` چون SQLite ندارد)
- جدید PWA: `app/manifest.ts`، `public/sw.js`، `app/offline/page.tsx`، `components/pwa/PwaClient.tsx`، `public/icons/*.png` (۴ فایل)
- تغییر: `app/layout.tsx` (متادیتای PWA + `<PwaClient/>`)، `next.config.mjs` (هدر `/sw.js`)، `package.json` (افزودن تست)
- جدید: `tests/pwa.test.ts`، این گزارش

## Migration و دستور اجرا (فقط Staging)
`prisma/migrations` هنوز وجود ندارد چون baseline باید با Prisma CLI ساخته شود (نیاز به نصب وابستگی‌ها):
1. `npm ci` (پس از `npm run lockfile:generate` / `npm install` در محیط دارای شبکه) → `npm run db:generate:pg` → `npm run db:validate:pg`
2. `npm run db:baseline:pg` (روی PostgreSQL خالیِ Staging)
3. `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/postgres-constraints/001_calendar_uniqueness.sql`
   - ایندکس جزئی برای تعطیلی سراسری (`consulateId IS NULL`)، تعطیلی شعبه‌ای، و یکتایی بازهٔ نوبت.
   - در صورت داده تکراری، پیش از ایجاد ایندکس با خطای روشن متوقف می‌شود.
   - Prisma ممکن است این ایندکس‌ها را در `migrate diff` به‌عنوان drift نشان دهد؛ آن‌ها را حذف نکنید.
به دیتابیس عملیاتی دست زده نشده است.

## نتایج واقعی تست
- `npm test`: ۴۲۹ تست، ۴۲۴ موفق، ۰ ناموفق، ۵ ردشده.
- `node --test tests/*.mjs`: ۹۷ تست، ۹۷ موفق.
- ۶ تست جدید PWA/قید: شامل اجرای واقعی `sw.js` در sandbox Node با Cache/Fetch ساختگی (نصب، فال‌بک آفلاین، رد POST/API/بین‌مبدأ، پاک‌سازی کش نسخهٔ قدیمی). بقیهٔ آن‌ها بررسی ایستای سورس است.

## وضعیت قابلیت‌ها
**نوشته‌شده و فقط با تست واحد/ایستا بررسی‌شده (در مرورگر/PostgreSQL آزمایش نشده):**
- Manifest، آیکون‌ها (ساده و موقتی؛ طراحی نهایی برند لازم است)، Service Worker، صفحهٔ آفلاین، نوار وضعیت اتصال، دکمهٔ نصب Android، راهنمای iPhone، اعلان/اعمال به‌روزرسانی نسخه، مدیریت نسخهٔ کش.
- سیاست کش: فقط `/offline`، آیکون‌ها و `/_next/static`؛ هرگز `/api`، صفحات کاربری، مدارک، پرداخت و توکن؛ هیچ عملیات آفلاینی صف یا موفق نمایش داده نمی‌شود.
- قید یکتای دیتابیس برای تعطیلی/بازهٔ نوبت (SQL آماده؛ اجرا نشده) و هندل خطای هم‌زمانی در دو API.

**اجرا‌نشده:** نصب وابستگی/lockfile، Prisma validate/generate، tsc، lint، build، اجرای Migration، تست هم‌زمانی روی PostgreSQL واقعی، تست PWA در Chrome/Safari/دستگاه واقعی، Lighthouse، تست RTL/موبایل، E2E، تست نفوذ، تست‌های ClamAV.

**انجام‌نشده (نیازمند تصمیم/دسترسی/زمان):**
- Push Notification (زیرساخت VAPID/سرویس موجود نیست).
- ابطال توکن هنگام خروج (نیازمند تصمیم دربارهٔ ذخیرهٔ نشست/جدول ابطال).
- سخت‌سازی CSP با nonce و حذف `unsafe-inline/unsafe-eval` (نیازمند آزمون مرورگر؛ هنوز Report-Only).
- Adapter درگاه بانکی (مشخصات رسمی و دسترسی Sandbox بانک ارائه نشده → «آماده‌سازی‌شده ولی اجرانشده»).
- UI مدیریت `timeZone` مرکز، فهرست رسمی تعطیلات از منبع معتبر.
- ریسک باقی‌مانده: ثبت تعطیلی و ساخت بازه در یک روز هم‌زمان با هم قید دیتابیسی ندارند (فقط یکتایی هر کدام تضمین می‌شود).

## به‌روزرسانی ۲ — مدیریت منطقهٔ زمانی مرکز (API)
- `/api/admin/branches` (POST/PATCH/GET): فیلد `timeZone` (IANA) با اعتبارسنجی `isValidTimeZone`؛ فقط `branch.manage` می‌نویسد. UI ویرایش در پنل مدیریت هنوز اضافه نشده است.
- تست: ۱ تست جدید؛ `npm test`: ۴۳۰ تست، ۴۲۵ موفق، ۰ ناموفق، ۵ ردشده. روی PostgreSQL/مرورگر اجرا نشده است.

## به‌روزرسانی ۳ — ابطال نشست هنگام خروج
- `POST /api/auth/logout`: علاوه بر پاک‌کردن کوکی، `sessionVersion` کاربر ۱ واحد افزایش می‌یابد و رویداد `LOGOUT` در Audit ثبت می‌شود؛ توکن کپی‌شده بلافاصله در `getSession` رد می‌شود.
- **تصمیم طراحی (قابل برگشت):** این به‌معنی خروج از همهٔ دستگاه‌های همان کاربر است (ابطال تک‌نشست نیازمند جدول jti و تغییر schema است). برای خاموش‌کردن: `LOGOUT_REVOKES_ALL_SESSIONS=0`.
- شکست ابطال هرگز مانع پاک‌شدن کوکی نمی‌شود.
- تست: ۱ تست ایستا؛ `npm test`: ۴۳۱ تست، ۴۲۶ موفق، ۰ ناموفق، ۵ ردشده. رفتار واقعی با دیتابیس/مرورگر آزمایش نشده است.

## به‌روزرسانی ۴ — فیلد منطقهٔ زمانی در پنل شعب + وضعیت پرداخت
- `components/super/BranchPanel.tsx`: ورودی `timeZone` (پیش‌فرض `Asia/Tehran`)؛ مقدار خالی ارسال نمی‌شود. اعتبارسنجی اصلی سمت سرور است. رندر در مرورگر آزمایش نشده است.
- تست: ۱ تست ایستا.
- **پرداخت:** قرارداد `lib/gateway/adapter.ts` و `/api/pay/callback` از قبل شامل بررسی اصالت، تطبیق مبلغ، استعلام سمت سرور، یکتایی شناسهٔ تراکنش و جلوگیری از تأیید دوباره (`updateMany` با شرط `PENDING`) است. هیچ Adapter بانکی ثبت نشده و `getGateway()` مقدار `null` می‌دهد؛ بنابراین پرداخت آنلاین باز نمی‌شود. Adapter واقعی **ننوشتم** چون مشخصات رسمی و دسترسی Sandbox بانک موجود نیست → «آماده‌سازی‌شده ولی اجرانشده».

## به‌روزرسانی ۵ — پویش ایستای کنترل دسترسی APIها (بدون تغییر کد)
- از ۹۵ فایل `route.ts`، ۸۸ مورد حداقل یک الگوی کنترل (`requireRole/requirePerm/actor/getSession/requestScope/Bearer/rateLimit`) دارند. این فقط وجود الگو در سورس است، نه اثبات صحت کنترل.
- ۷ مورد بدون این الگوها بررسی دستی شدند: `announcements`، `tariffs`، `theme`، `seo/redirect` و `media/[id]` عمداً عمومی‌اند (`media` فقط با شناسهٔ نامحدس و هدر nosniff؛ مطمئن شوید فقط رسانهٔ عمومی سایت در آن ذخیره می‌شود). `health` بدون احراز هویت فقط وضعیت بولی و زمان کارکرد/تأخیر برمی‌گرداند (ریسک کم؛ در صورت نیاز پشت شبکهٔ داخلی قرار دهید). `account/family/[id]/biometric` با `requireAfghanCitizen` و فیلتر `guardianId` در برابر IDOR محافظت شده است.
- **انجام‌نشده:** تست نفوذ پویا (IDOR/CSRF/XSS/SSRF روی سرور در حال اجرا)، چون اجرای برنامه ممکن نبود.
