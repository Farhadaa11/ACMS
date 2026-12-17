# Stage 30–32 — آزمون یکپارچه‌ی Workflow / Assignment / SLA روی PostgreSQL

فایل: `tests/engines-postgres.integration.test.ts` — ۳ آزمون روی دیتابیس واقعی (نه mock):

**Workflow**: ساخت تعریف و انتشار؛ نسخه‌ی منتشرشده تغییرناپذیر (`VERSION_IMMUTABLE`) و انتشار دوباره رد؛ کد تکراری؛ شروع دوباره‌ی همان پرونده (`ALREADY_ACTIVE`) و شروع هم‌زمان دوتایی (فقط یکی)؛ تأیید مرحله‌ای و همگام‌سازی وضعیت پرونده؛ تکرار با همان کلید (`replay`) بدون ثبت دوباره؛ تأییدکننده‌ی متمایز (`SAME_APPROVER`)؛ نبود مجوز (`FORBIDDEN`)؛ دلیل اجباری برای بازگشت و رد؛ بازگشت به مرحله‌ی قبل؛ رد با ثبت دلیل و تاریخچه؛ هم‌زمانی دو تأیید نهایی (فقط یکی موفق) و رد عملیات پس از اتمام.

**Assignment**: نبود مجوز و دلیل؛ رد تخصیص دستی به کارمند غیرفعال و شعبه‌ی دیگر؛ ظرفیت واقعی (۳ کارمند با ظرفیت ۱ → ۳ تخصیص متمایز، چهارمی `NO_ELIGIBLE`)؛ `UNCHANGED`؛ رد تغییر مسئول به کارمند پُر مگر با `overrideCapacity`؛ تاریخچه (ردیف قبلی غیرفعال، یک ردیف فعال)؛ دو تخصیص هم‌زمان برای آخرین جای خالی (فقط یکی).

**SLA**: مهلت مرحله محاسبه می‌شود؛ پس از گذشتن مهلت دقیقاً یک رویداد `BREACHED` و اسکن مکرر idempotent؛ تمدید بدون مجوز/بدون دلیل رد؛ تمدید معتبر → `SlaExtension` با ثبت‌کننده + رویداد `EXTENDED` + مهلت جدید.

## اجرا (Windows)
خودکار داخل `scripts\local-verify.ps1` (مرحله‌ی «workflow/assignment/SLA integration»). یا دستی روی همان PostgreSQL موقت:
```powershell
docker compose -f compose.stage34-payment-test.yaml up -d --wait
$env:ACMS_DB_PROVIDER="postgresql"; $env:DATABASE_URL="postgresql://acms_test:acms_local_test_only@127.0.0.1:55432/acms_payment_test?schema=public"; $env:DIRECT_URL=$env:DATABASE_URL
node scripts/generate-prisma.mjs --provider=postgresql; npx prisma db push --schema prisma/schema.postgres.prisma
$env:ACMS_RUN_PG_ENGINE_INTEGRATION="1"; npm run test:engines:pg
docker compose -f compose.stage34-payment-test.yaml down
```
حفاظ‌ها: فقط با فلگ، فقط میزبان محلی، فقط دیتابیس `acms_payment_test`؛ در `npm test` عمومی نیست. داده‌ها با پیشوند یکتا ساخته می‌شوند و دیتابیس موقت (tmpfs) با `down` پاک می‌شود.

## وضعیت
**NOT VERIFIED**: این آزمون‌ها اینجا اجرا نشده‌اند (PostgreSQL و node_modules نیست)؛ فقط کامپایل/skip و نگهبان ایستا (`tests/engines-integration-guard.test.mjs`) اجرا شده. ممکن است اولین اجرا خطاهای واقعی نشان دهد (مثلاً فیلد اجباری مدل User/Consulate در fixture یا نام کد خطا)؛ لاگ را بفرستید تا اصلاح کنم. تا PASS نشدن، Workflow/Assignment/SLA «روی DB واقعی» ثابت‌شده حساب نمی‌شود.
