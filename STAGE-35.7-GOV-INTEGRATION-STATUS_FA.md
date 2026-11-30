# Stage 35.7 — وضعیت اتصال دولتی (بخش اول)

**وضعیت مرحله: Partial.**

- `lib/gov-integration-core.ts`: وضعیت هر سامانه از env؛ بدون URL با https، توکن و شمارهٔ مجوز کتبی = `NOT CONNECTED — NOT VERIFIED`. پیکربندی کامل هم فقط `CONFIGURED — NOT VERIFIED` است. تفسیر پاسخ: خطا، پاسخ غیراصیل یا بدون شناسهٔ پیگیری هرگز تأیید هویت نیست. کلید Idempotency برای جلوگیری از استعلام تکراری.
- `GET /api/admin/integrations` (فقط `it.manage`، با Audit): بدون توکن/نشانی در پاسخ.
- تست: `tests/gov-integration.test.ts` (۵ تست، موفق).

**BLOCKED — نیازمند API رسمی و مجوز سازمان مربوطه:** ارسال واقعی استعلام، ثبت تبادل در دیتابیس، Retry. این‌ها پیاده‌سازی نشده‌اند.

## بخش دوم — کلاینت واقعی تبادل (آمادهٔ اتصال)
- `lib/gov-exchange.ts`: ارسال HTTPS واقعی با `Authorization: Bearer`، `Idempotency-Key`، `X-Authorization-Ref`؛ timeout ۱۵ ثانیه، بدون دنبال‌کردن redirect؛ اصالت پاسخ با امضای HMAC-SHA256 در هدر `X-Signature`؛ حداکثر ۳ تلاش با backoff (۰/۳۰/۱۲۰ ثانیه)؛ Claim اتمیک برای جلوگیری از ارسال هم‌زمان؛ فقط ۴ فیلد حداقلی هویت ارسال می‌شود (تلفن، نشانی، شمارهٔ پاسپورت ارسال نمی‌شود).
- `lib/gov-exchange-store.ts` + مدل `GovExchange` (هر سه schema) + `prisma/postgres-constraints/008_stage35_7_gov_exchange.sql` (یکتایی کلید، CHECK وضعیت).
- `POST/GET /api/admin/integrations/exchange` (`case.review`، در دامنهٔ دید کارمند، rate limit، Audit). نتیجه هرگز پرونده را خودکار تأیید نمی‌کند.
- env اضافه: `ACMS_GOV_<SYSTEM>_RESPONSE_SECRET` (≥۱۶ نویسه).
- تست: `tests/gov-exchange.test.ts` با سرور HTTP محلی واقعی (۱۰ تست: بلاک بدون پیکربندی، هدرها، حداقل‌سازی، Idempotency، امضای نامعتبر، بدون trackingId، NO_MATCH، ۵۰۰/redirect/backoff/سقف تلاش، قطع شبکه، ۴ درخواست هم‌زمان = ۱ ارسال).

### هنگام اتصال واقعی فقط این‌ها را تطبیق بدهید
قرارداد واقعی هر وزارتخانه (مسیر، نام فیلدها، روش امضا/احراز، مثلاً mTLS) نامعلوم است و فرضی ساخته نشد. فقط تابع `callGov` در `lib/gov-exchange.ts` تغییر می‌کند؛ Idempotency، Retry، ثبت دیتابیس، Audit و API دست‌نخورده می‌مانند.
**BLOCKED — نیازمند API رسمی و مجوز سازمان مربوطه:** تست اتصال واقعی. **NOT VERIFIED:** اجرای مهاجرت روی PostgreSQL و `prisma generate` (مدل جدید).

## بخش سوم — استعلام هویت/مالکیت در حواله و اتصال حوالهٔ بانکی
**دروازهٔ استعلام رسمی (وزارت داخله/خارجه) در انتقال وجه**
- `POST /api/admin/transfers/gov-inquiry` `{id, party: SENDER|RECEIVER, system: MOI|MOFA|…, kind: IDENTITY_INQUIRY|OWNERSHIP_INQUIRY}`؛ مجوزها: `finance.approve` + `transfer.identity.view` و دسترسی دفتر سراسری. `GET ?id=` فقط وضعیت‌ها را می‌دهد. شمارهٔ مدرک فرستنده فقط در سرور رمزگشایی و به‌عنوان `documentNumber` ارسال می‌شود.
- اگر `TRANSFER_GOV_IDENTITY_REQUIRED=SENDER` (یا `SENDER,RECEIVER`) باشد، مرحلهٔ «پاک‌شدن تطبیق» (`clear`) بدون استعلام `CONFIRMED` همان طرف مسدود است؛ `REJECTED`، `UNCONFIRMED`، خطا یا نبود اتصال هم مانع است. پیش‌فرض: غیرفعال. سامانهٔ استعلام: `TRANSFER_GOV_SYSTEM` (پیش‌فرض MOI).
- قاعدهٔ دو نفره، watchlist و سقف‌ها بدون تغییر ماندند.

**حوالهٔ بانکی (آداپتور HTTP شریک)**
- `lib/partners/http-adapter.ts` با `Partner.adapter="http"`؛ env: `PARTNER_HTTP_URL` (https)، `PARTNER_HTTP_TOKEN`، `PARTNER_HTTP_RESPONSE_SECRET`. اجرای واقعی همچنان نیازمند `TRANSFER_LIVE=true` است.
- ارسال با Idempotency-Key، مبالغ BigInt به‌صورت رشته، پاسخ با امضای HMAC؛ ۴xx قطعی (به‌جز 408/429) = رد؛ ۵xx/۴۲۹/امضای نامعتبر/ساختار نامعتبر = نتیجهٔ نامشخص که انتقال را در `SUBMITTED` برای تطبیق نگه می‌دارد و هرگز تکرار کورکورانه نمی‌شود.
- اکشن جدید `reconcile` در `PATCH /api/admin/transfers`: وضعیت را از بانک می‌پرسد؛ `COMPLETED/FAILED` با CAS داخل تراکنش و Audit ثبت می‌شود، `PENDING` تغییری نمی‌دهد.
- تست: `tests/transfer-bank-gov.test.ts` (۷ تست، سرور HTTP محلی واقعی).

**BLOCKED — نیازمند قرارداد و مشخصات رسمی بانک/وزارتخانه:** مسیرها/فیلدها/روش احراز واقعی (فقط `http-adapter.ts` و `callGov` تغییر می‌کنند)، تست اتصال واقعی.
**NOT VERIFIED:** مهاجرت PostgreSQL، `prisma generate`، build کامل.
