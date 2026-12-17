# بستهٔ پوشش شکاف‌ها — ۲۰۲۶-۱۱-۱۳

## اجرا پس از اعمال بسته
قبل از هر چیز `ID_ENC_KEY` و `ID_HASH_KEY` را در محیط تنظیم کنید (`openssl rand -base64 48`؛ هرکدام ≥۳۲ بایت). بدون آن‌ها ثبت‌نام و ویرایش پروفایل عمداً خطا می‌دهد.
```bash
npx prisma generate && npx prisma db push      # مدل‌های Attendance, SecurityEvent و فیلد Service.audience (پشتیبان‌گیری کنید)
npx tsx scripts/backfill-audience.ts           # یک‌بار؛ خدمات قدیمی را صریح می‌کند (VISA→NON_AFGHAN)
npx tsx scripts/encrypt-identity.ts --dry-run  # شمارش؛ سپس بدون --dry-run (پس از پشتیبان‌گیری) برای رمزکردن ردیف‌های قدیمی
npm test
```
متغیرهای جدید در `.env.example`: `ATTENDANCE_FACE_ROLES`، `ROUTING_FALLBACK`، `CSP_ENFORCE`.

## انجام‌شده
| شکاف | اقدام |
|---|---|
| Rate limit | تغییر رمز (۵/۱۵ دقیقه)، آپلود مدرک، تغییر/لغو نوبت. ورود، تغییر رمز و تأیید OTP اکنون از شمارندهٔ مشترک دیتابیس (`RateBucket`, `lib/ratelimit-shared.ts`) استفاده می‌کنند و در چند instance هم معتبرند؛ در خطای DB به حافظه برمی‌گردند. بقیهٔ مسیرها هنوز در حافظه‌اند. |
| CSRF | بررسی Origin/Sec-Fetch-Site برای همهٔ APIهای تغییردهنده در middleware (`lib/csrf-core.ts`). |
| CSP | بخش بی‌ریسک (object-src، base-uri، form-action، frame-ancestors) اجباری شد؛ سیاست کامل با `CSP_ENFORCE=1`. |
| Hard-code ویزا | فیلد `Service.audience`؛ ردیف‌های قدیمی (خالی) به قاعدهٔ VISA برمی‌گردند. |
| حضور و غیاب | مدل، API (`/api/attendance`, `/api/admin/attendance`)، پنل، مجوزهای `attendance.self/view`، چهرهٔ fail-closed. |
| Security Portal | مدل `SecurityEvent`، ثبت از ورود/نرخ/رد دسترسی/تغییر رمز، `/api/admin/security`، پنل، شاخص‌های brute force/flood/probing. |
| Fallback مسیریابی | `ROUTING_FALLBACK=queue` ← صف تخصیص مرکزی (فقط مدیر کل می‌بیند). |
| رمزنگاری شمارهٔ مدارک | AES-256-GCM با AAD و کلیدهای نسخه‌دار (`lib/field-crypto.ts`) روی `ApplicantProfile`/`FamilyMember.identityDocumentNumber` و `ConsularRequest.nationalId`؛ blind index (`identityDocumentHash`) برای تشخیص تکراری؛ چرخش کلید با `ID_ENC_KEY_PREV` و `scripts/encrypt-identity.ts`. ردیف‌های قدیمی تا اجرای اسکریپت خوانا می‌مانند (سازگاری)، ولی تا آن زمان رمز نیستند. |
| گزارش Excel | `format=xls` (SpreadsheetML بدون وابستگی؛ Excel ممکن است هشدار پسوند نشان دهد). |

## انجام‌نشده (نیازمند زیرساخت یا تصمیم)
- **PDF گزارش:** نیازمند کتابخانه + فونت فارسی (نصب بسته ممکن نبود).
- **Role/Permission در دیتابیس:** نقش‌ها هنوز در `rbac-core.ts` ثابت‌اند؛ مهاجرت آن `effectivePermissions` همگام را در کل کد تغییر می‌دهد.
- **PostgreSQL / Redis** برای rate limit و OTP چندنمونه‌ای، **درگاه پرداخت واقعی**.
- **WAF/DDoS** واقعی: زیرساختی (nginx/Cloudflare). فقط شاخص نمایش داده می‌شود.
- حذف `unsafe-inline/eval` از script-src (نیازمند nonce و آزمون مرورگر).
- ترجمهٔ پشتوی پیام‌های جدید پیش‌نویس است و باید گویشور بازبینی کند.

## وضعیت راستی‌آزمایی
۱۵۸ تست منطق خالص (شامل `tests/gaps.test.ts`) اجرا و پاس شد. مسیرهای API و UI فقط از نظر سینتکس بررسی شدند؛ `npm install`، `prisma validate`، `next build` و آزمون با دیتابیس اجرا نشد و باید در محیط شما انجام شود.
