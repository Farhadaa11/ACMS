# AUDIT.md — Phase 1 (وضعیت واقعی مخزن)

تاریخ: 2026-11-29. دامنه: فقط محتوای `acms-complete.zip`. **سامانه‌ی وب ACMS Enterprise در این مخزن نیست**، پس بخش‌های وب/دیتابیس/پنل‌ها قابل ممیزی نبودند و «موجود» فرض نشده‌اند.

## نتیجه‌ی کلی
| بخش Directive | وضعیت | شواهد |
|---|---|---|
| اپ موبایل Expo (نه WebView) | **موجود، تست‌شده در سطح منطق** | `android-app/` — ورود، MFA، قفل برنامه، خدمات، پرونده‌ها، پرداخت، نوبت، آپلود مدرک؛ ۱۶۳ تست سبز. روی دستگاه اجرا نشده |
| iOS | **پیکربندی شد، ساخته/اجرا نشده** | `app.json` بلوک ios، `eas.json` |
| ورود موبایل (Backend) | **هسته تست‌شده؛ route ها قالب** | `backend-mobile-module/` — ۱۸ تست؛ `prisma-store`, routes, `deps.ts` اجرا/تست نشده؛ به منطق ورود وب وصل نیست |
| آپلود مدرک هویتی | **محافظ تست‌شده؛ بدون OCR/Classifier** | `identity-upload-patch/` — ۷ تست؛ همه‌ی عکس‌ها به بررسی دستی می‌روند |
| دیتابیس / Schema | **فقط جدول‌های نشست موبایل** | `prisma/mobile-auth.prisma` + migration/down؛ روی PostgreSQL واقعی اجرا نشده |
| Docker / TLS | **قالب، اجرا نشده** | `docker-compose.yml`, `Caddyfile`؛ فرض می‌کند `web/Dockerfile` وجود دارد |
| Service Catalog، فرم‌های پویا، Checklist | **وجود ندارد در این مخزن** (اپ فقط schema فرم را از سرور می‌خواند) | `serviceFormSchema.mjs` |
| Validation / Rule / Workflow / Identity engines | **قبلاً نبود** → اکنون `core-engines/` (منطق خالص، ۲۰ تست) — هنوز به هیچ API/DB وصل نیست | |
| OCR، Image Quality، Face Matching | **وجود ندارد** | نیازمند موتور/مدل واقعی و تصمیم سیاستی |
| Duplicate Detection، Discrepancy Center، Notifications، Finance، Audit append-only، RBAC کامل، Backup | **وجود ندارد در این مخزن** (Audit/RBAC در سامانه‌ی وب فرض می‌شود) | |
| پنل کارمند/مدیر/مالی، گزارش‌ها | **وجود ندارد در این مخزن** | |

## مشکلات و ریسک‌های یافت‌شده
1. **اپ و سرور وصل نیستند**؛ تا ادغام ماژول در وب، login واقعی کار نمی‌کند. (README هم همین را می‌گوید.)
2. ~~login بدون `deviceId`~~ — رفع شد (این نسخه).
3. `expo-crypto` به `package.json` اضافه شد ولی نصب/نسخه‌اش بررسی نشده (`npm run install:fix`).
4. `limiter` در ماژول بک‌اند باید روی backend مشترک (Redis/DB) باشد؛ حافظه‌ی محلی در چندنمونه‌ای کافی نیست.
5. آزمون هم‌زمانی refresh-token فقط روی store حافظه‌ای انجام شده، نه PostgreSQL.
6. تقویم جلالی: الگوریتم ریاضی ۳۳ساله پیاده شد؛ **تطبیق با تقویم رسمی افغانستان انجام نشده** (UNVERIFIED).
7. هیچ قانون/مدرک/تعرفه‌ی رسمی در مخزن نیست؛ طبق Directive چیزی ساخته نشد و همه‌ی قوانین باید `UNVERIFIED / NEEDS ADMIN APPROVAL` شروع شوند.
8. Build/Docker/E2E/دستگاه واقعی: **اجرا نشده**.

---
## به‌روزرسانی پس از دریافت `acms-official-forms-patch.zip`
- **سامانهٔ وب واقعی وجود دارد** (Next 15 + Prisma 5.22، SQLite/PostgreSQL، `face-api`، `sharp`، ClamAV، audit chain). فقط ۵ فایل آن را دیده‌ام؛ ردیف‌هایی از جدول بالا که نوشته‌ام «وجود ندارد در این مخزن» (Audit، RBAC، Workflow، پرداخت/مالی، OCR رسید، کیفیت دوربین، Backup) **در وب به‌احتمال زیاد وجود دارند** — فقط از نام تست‌های `package.json` می‌دانم و کارکردشان را راستی‌آزمایی نکرده‌ام.
- نتیجهٔ بررسی patch: `official-forms-patch/REVIEW.md`.
- `core-engines/` ممکن است با منطق موجود در وب هم‌پوشانی داشته باشد (workflow-guards، engines، forms). قبل از ادغام باید با نسخهٔ وب مقایسه شود، نه اینکه دو منبع حقیقت بسازیم.
