# ماتریس parity فیچرهای وب و اندروید ACMS — فاز inventory (۱)

تاریخ: ۲۰۲۶-۱۲-۱۰ · شاخه: `master` (هر دو مخزن) · ریشه وب: `ACMS-STAGE64.28/` (Next.js) · کلاینت موبایل: `ACMS-STAGE64.28/android-app/` (Expo ~54)

این سند حاصل بازبینی کد است، نه ادعای اجرای فیچر. برچسب‌ها:
`IMPLEMENTED_AND_TESTED` · `IMPLEMENTED_NOT_TESTED` · `PARTIAL` · `WEB_ONLY` · `ANDROID_ONLY` · `BACKEND_ONLY` · `MISSING` · `BLOCKED`

## بaseline تأییدشده
- اندروید: `npm run typecheck` = ۰ خطا · `npm run test:all` = ۲۰۸ تست، ۲۰۷ pass، ۱ fail شناخته‌شده (architecture-guard؛ URL خارجی CDN قرآن در `app/welcome.tsx:21` — رفع آن در فاز ۲ تأیید شده است).
- وب: ۱۵۶ API route در `app/api` · ۲۳ مسیر صفحه در `app/` · سوئیت تست وب (~۱۴۰ فایل تست در `package.json › scripts.test`) در این فاز اجرا نشده است.
- دیتابیس: `.env.local` با `file:./dev.db` (SQLite توسعه، `prisma/dev.db` موجود) بر `.env` غلبه می‌کند؛ `.env` به Neon ابری هم اشاره دارد. **هیچ migrationای تا شناسایی قطعی محیط توسعه انجام نمی‌شود** (طبق بند ۱۶).

## مسیرهای صفحات وب (۲۳)
`/`، `account`، `change-password`، `dashboard` (+`service/[code]`، `transfers`)، `documents/[requestId]`، `email-verification`، `exchange`، `history` (+`[slug]`)، `login`، `messenger`، `offline`، `passport`، `password-recovery`، `pay`، `portal/my-applications`، `register`، `signup`، `super`، `visa`

## مسیرهای اندروید (۱۵)
`index`، `welcome`، `login`، `password-recovery`، `face-verify`، `upload-document` + تب‌ها: `home`، `services`، `cases`، `messages`، `profile` (+ مخفی: `appointments`، `payments`، `profile-edit`، `information`)

## ماتریس فیچرها

| ناحیه | وب | اندروید | وضعیت |
|---|---|---|---|
| A. ثبت‌نام (signup/register، OTP ایمیل، رضایت، جلوگیری از حساب تکراری) | `app/signup` + `api/auth/register` + `api/auth/email/verify|resend` | ندارد؛ login فقط به وب لینک می‌دهد (`signupUrl()`) | **WEB_ONLY** |
| B. ورود/امنیت: login+password | `api/auth/login` | `api/mobile/auth/login` | IMPLEMENTED_NOT_TESTED (تست واحد contract دارد؛ تست دستگاهی نه) |
| B. MFA/OTP | `api/auth/mfa/*`، `api/auth/otp/verify` | `api/mobile/auth/mfa/verify` | PARTIAL |
| B. بازیابی رمز | `app/password-recovery` + ۳ route | همان ۳ route مشترک | IMPLEMENTED_NOT_TESTED |
| B. تغییر رمز | `app/change-password` + `api/account/password` | ندارد | **WEB_ONLY** |
| B. WebAuthn/بیومتریک سمت سرور | `api/auth/webauthn/*` (۴ route)، `api/account/biometric` | ندارد (بیومتریک اندروید فقط قفل محلی است — صحیح طبق سیاست) | WEB_ONLY |
| B. مدیریت نشست/دستگاه‌ها | — | `api/mobile/auth/me|logout|logout-all`، `api/mobile/devices` (BACKEND_ONLY؛ UI اندروید فقط نمایش وضعیت نشست دارد) | PARTIAL |
| C. پروفایل شهروند: مشاهده/ویرایش | `app/account` + `api/account` (GET/PATCH با نسخه‌بندی) | `profile.tsx` + `profile-edit.tsx` از همان API | IMPLEMENTED_NOT_TESTED |
| C. عکس پروفایل | `api/face/photo/[userId]`، خانواده: `api/account/family/[id]/photo` | ندارد | **WEB_ONLY** |
| C. مدارک هویتی ثبت‌شده | `api/account/identity-docs` (+`[id]`) | ندارد | **WEB_ONLY** |
| C. خانواده/سرپرستی (household, family) | `api/account/household`، `api/account/family/*` (۶ route) | ندارد | **WEB_ONLY** |
| C. ترجیح زبان | وب (i18n تست دارد) | LanguageProvider با ۳ زبان؛ پشتو placeholder (۲۰۹ کلید) | PARTIAL |
| D. کاتالوگ خدمات | `api/services` + صفحات سرویس | `services.tsx` از همان `/api/services` | IMPLEMENTED_NOT_TESTED |
| D. فرم ساختاری خدمت + ثبت درخواست | `api/requests` (POST) + `api/requests/form` | `services.tsx` فرم چندمرحله‌ای + draft امن + idempotency به همان `/api/requests` | IMPLEMENTED_NOT_TESTED |
| D. فرم‌های رسمی/آفیشل | `api/requests/official`، official-form PDF renderer | ندارد | **WEB_ONLY** |
| E. پرونده‌ها: لیست/جزئیات/timeline | `api/my/applications`، `api/requests/progress`، `app/portal/my-applications` | `cases.tsx` از همان دو API (+timeline از `events[]`) | IMPLEMENTED_NOT_TESTED |
| E. اصلاح و بازارسال مدرک | `api/documents` (POST/GET) | `upload-document.tsx` به همان endpoint | IMPLEMENTED_NOT_TESTED |
| E. پیام کارمند روی پرونده | `api/admin/message` (سمت کارمند) | نمایش در `messages.tsx` (از `/api/mobile/messages`) | PARTIAL |
| F. پرداخت: فاکتور/درگاه/رسید دستی/تاریخچه | `api/invoices`، `api/pay` (+`callback`، `manual`) | `payments.tsx` از همان routeها | IMPLEMENTED_NOT_TESTED |
| F. OCR رسید بانکی | `lib/payment-receipt-ocr-core.ts` + adapter به `ACMS_OCR_URL` (خودمیزبان)؛ تست دارد | همان backend (آپلود از اندروید به `/api/pay/manual`) | BACKEND_ONLY (بدون engine زنده در این محیط — adapterها stub‌اند: «runtime unavailable») |
| G. نوبت‌دهی | `api/appointments*` (۵ route) + slip | `appointments.tsx` از همان routeها | IMPLEMENTED_NOT_TESTED |
| H. پیام/اعلان | `api/mobile/messages`، announcements، notification-routing | `messages.tsx` (خواندنی) | PARTIAL (بدون unread-badge و ترجیحات اعلان) |
| I. سایر وب: `exchange` (صرافی) | `app/exchange` + `api/exchange-rate|rate|transfers*` | ندارد | **WEB_ONLY** |
| I. `history` (تاریخچه) | `app/history` + `api/admin/history` | ندارد | **WEB_ONLY** |
| I. `messenger` / `complaints` / `tickets` | `app/messenger`، `api/complaints`، `api/admin/tickets` | ندارد | **WEB_ONLY** |
| I. `passport`/`visa` مسیرهای تخصصی | `app/passport`، `app/visa`، `api/passport/applications` | ندارد (از طریق کاتالوگ خدمات پوشش داده می‌شود؟ — نیازمند تصمیم محصول) | WEB_ONLY |
| I. `track` عمومی | `api/track` | `cases.tsx` جستجو با کد پیگیری (ورود لازم دارد) | PARTIAL |
| Face verification | وب: کامل — `api/auth/face/challenge|step|verify` (دوربین، FACE/YAW/PITCH، evidence) | فقط `face-verify.tsx` = گیت بیومتریک محلی + فراخوان face-complete؛ **هیچ captureای ندارد** (مسیر سرور در `docs/audit/10` مستند شده) | وب: IMPLEMENTED_NOT_TESTED · اندروید: **MISSING** (BLOCKED بر `expo-camera` — نصب‌نشده) |
| Video/liveness | `api/requests/verification/challenge|session`، `api/v1/biometric/challenges*` | ندارد | BACKEND_ONLY / BLOCKED (هم expo-camera، هم تصمیم policy لازم است) |
| کارمند/مدیر/ادمین | `app/dashboard`، `app/super` + ~۷۰ route زیر `api/admin/*` و `api/staff/review*` | ندارد (اپ فعلی فقط شهروند است) | **WEB_ONLY** — ساخت اپ نقش‌محور فاز ۹ |
| OCR اسناد هویتی | adapter به `ACMS_OCR_URL` + MRZ TD3 محلی (`lib/identity/ocr.ts`, `mrz.ts`) | همان backend مشترک | PARTIAL (engine خارجی پیکربندی‌نشده؛ MRZ محلی واقعی) |
| گیت کامل‌بودن مدارک قبل از ثبت/فاکتور | `tests/document-review-gate.test.ts`, `workflow-gates-core` (backend قوانین دارد) | سمت کلاینت فقط checklist نمایشی | PARTIAL — نیازمند اتصال گیت سرور به جریان ثبت (فاز ۸) |

## مسدودکننده‌های قطعی (گزارش صادقانه)
1. **دوربین native اندروید**: `expo-camera` نصب نیست → فیچرهای Face/Video اندروید BLOCKED تا تأیید نصب پکیج (نیازمند prebuild/rebuild native).
2. **OCR engine زنده**: PaddleOCR/Tesseract در این محیط runtime ندارند؛ adapterهای موجود stub‌اند. ادعای پشتیبانی فقط پس از راه‌اندازی `ACMS_OCR_URL` و benchmark.
3. **فونت‌ها**: `assets/fonts` خالی؛ کار تایپوگرافی تا تحویل فایل‌های ttf متوقف است.
4. **پشتو**: ۲۰۹ کلید placeholder — بازپرداخت ترجمه با برچسب «needs native review» در فاز ۲.
5. **migration دیتابیس**: تا شناسایی قطعی dev، ممنوع.
