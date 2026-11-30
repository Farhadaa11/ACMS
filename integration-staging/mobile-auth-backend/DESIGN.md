# طراحی بک‌اند موبایل ACMS (احراز هویت، نشست، آپلود)

## وضعیت صادقانه
زیپ ACMS Enterprise در دسترس نبود. بنابراین:
- **اجراشده و تست‌شده (۱۸ تست سبز):** `lib/mobile/session-core.ts`، `lib/mobile/login-core.ts` (مستقل از Next/Prisma).
- **قالب، اجرا/تست‌نشده:** `prisma-store.ts`، `route-helper.ts`، مسیرهای `app/api/mobile/auth/*`، `deps.ts`، migration SQL، `session-bridge.md`.
- **باید شما وصل کنید (نام‌ها را ندیده‌ام):** منطق ورود وب، `rateLimitShared`، زنجیرهٔ audit، `getSession()`، `lib/access`، `app/api/documents/route.ts`.

## معماری
اپ ← HTTPS ← `/api/mobile/auth/*` ← **هسته** (`login-core` + `session-core`) ← پورت‌ها: `WebAuthPort` (همان منطق ورود وب)، `Limiter`، `AuditFn`، `SessionStore`/`ChallengeStore`/`DeviceStore` (Prisma).
اصل: مسیر موبایل هیچ منطق رمز/قفل/MFA جدیدی ندارد؛ همه از `WebAuthPort` می‌گذرد. هر درخواست با Bearer دوباره نقش/وضعیت کاربر را می‌سنجد.

## تصمیم‌های طراحی
| موضوع | انتخاب | دلیل |
|---|---|---|
| Access token | opaque، ۲۵۶ بیت، فقط HMAC در DB، ۱۰ دقیقه | ابطال فوری، بدون وابستگی JWT. به‌همین دلیل `MOBILE_ACCESS_SECRET` لازم نیست؛ فقط `MOBILE_TOKEN_PEPPER` |
| Refresh | opaque ۲۵۶ بیت، هر سطر = یک نسل، rotation در هر refresh | رد توکن قدیمی با `UPDATE ... WHERE rotatedAt IS NULL` (اتمیک) |
| Reuse | استفادهٔ مجدد پس از ۱۰ ثانیه ⇒ ابطال کل `familyId` + audit؛ داخل ۱۰ ثانیه فقط ۴۰۱ | رقابت مشروع دو درخواست هم‌زمان، کاربر را بیرون نیندازد (trade-off آگاهانه) |
| انقضا | idle ۱۴ روز (از آخرین refresh)، absolute ۳۰ روز (با rotation تمدید نمی‌شود) | env قابل‌تنظیم |
| دامنهٔ هش | `refresh:` و `access:` جدا | هش یکی جای دیگری قبول نمی‌شود |
| MFA | چالش ۲۵۶ بیتی (فقط هش ذخیره)، TTL ۵ دقیقه، حداکثر ۵ تلاش، یک‌بارمصرف اتمیک | قبل از کد هیچ توکنی صادر نمی‌شود |
| نقش | فقط `CITIZEN`، **بعد از** رمز درست (۴۰۳ `ROLE_NOT_ALLOWED`)؛ دوباره در refresh/MFA/هر درخواست | کارمند/ادمین هرگز نشست موبایل ندارد |
| شکست ورود | پیام عمومی، کف زمان ۳۰۰ms، dummy bcrypt در `verifyCredentials` | ضد enumeration/timing |
| Rate limit | کلید IP، حساب (هش‌شده)، دستگاه برای login؛ IP+چالش برای MFA؛ IP برای refresh | کلیدها هش‌شده‌اند، IP/نام کاربری خام در لاگ نیست |

## قرارداد مسیرها (نسبت به قرارداد v2 اپ)
`login` ← `{username,password,deviceId,deviceLabel?,platform?,appVersion?}` ← `200 {accessToken,refreshToken,expiresIn,requestId}` یا `200 {mfaRequired:true,challengeId}` (بدون توکن).
`mfa/verify` ← `{challengeId,code}`. `refresh` ← `{refreshToken}` ← ۲۰۰/۴۰۱ `INVALID_TOKEN`. `logout` ← همیشه ۲۰۰ (idempotent، کل خانواده را می‌بندد).
خطاها: `BAD_REQUEST`۴۰۰، `INVALID_CREDENTIALS`۴۰۱، `ACCOUNT_LOCKED`۴۲۳، `RATE_LIMITED`۴۲۹+`Retry-After`، `ROLE_NOT_ALLOWED`۴۰۳، `MFA_INVALID`/`MFA_CHALLENGE_EXPIRED`۴۰۱. همه `Cache-Control: no-store`.
**ناتمام:** `GET /me`، `GET|DELETE /devices`، `POST /logout-all` (سرویس `logoutAll` آماده است؛ route و Bearer-auth لازم).

## چک‌لیست اتصال (به ترتیب)
1. schema را از `prisma/mobile-auth.prisma` اضافه و relation به User را بگذارید؛ migration را روی staging اجرا کنید؛ تست `migration-safety` موجود را اجرا کنید؛ `down.sql` را بیازمایید.
2. `deps.ts`: `verifyCredentials` باید **همان تابعی** باشد که ورود وب صدا می‌زند (شمارش تلاش، قفل، وضعیت حساب، تصمیم MFA). اگر آن تابع به cookie/Response گره خورده، منطقش را به تابع خالص بشکنید تا وب و موبایل هر دو از آن استفاده کنند.
3. `Limiter` را روی `rateLimitShared` با backend مشترک (Redis/DB) بگذارید؛ در چندنمونه‌ای حافظهٔ محلی کافی نیست.
4. `getSession()` را طبق `session-bridge.md` گسترش دهید؛ نبود Bearer = رفتار فعلی.
5. محافظ نقش کانال `mobile` در مسیرهای کارمند/ادمین؛ تست «کارمند با Bearer ⇒ ۴۰۳» روی مسیرهای واقعی.
6. env در `production-env`: `MOBILE_TOKEN_PEPPER` (≥۳۲ نویسه، تصادفی)، `MOBILE_ACCESS_TTL_SEC`، `MOBILE_IDLE_DAYS`، `MOBILE_ABSOLUTE_DAYS`، `MOBILE_REUSE_GRACE_SEC`؛ نبودشان در production ⇒ شکست راه‌اندازی. چرخش pepper همهٔ نشست‌ها را باطل می‌کند (برنامهٔ چرخش لازم).
7. `clientIp`: فقط پروکسی مورد اعتماد؛ HSTS/TLS≥1.2 در لایهٔ ورودی.
8. cron پاکسازی: حذف `MobileSession` با `absoluteExpiresAt` گذشته (+۷ روز) و `MobileMfaChallenge` منقضی.
9. audit: `MOBILE_LOGIN_OK/FAIL`، `MOBILE_REFRESH`، `MOBILE_REUSE_DETECTED`، `MOBILE_LOGOUT` (دستگاه/آپلود در فاز بعد). هسته هرگز راز نمی‌دهد؛ هنگام اتصال هم چیزی اضافه نکنید.

## آپلود مدارک (B6)
پچ `acms-identity-upload-patch` + بلوک INTEGRATION.md در `app/api/documents/route.ts` (احراز و مالکیت ← guard ← `sharp` re-encode با `limitInputPixels` ← classifier/`UNSURE` ← `saveEncrypted`). بدون موتور OCR واقعی همه به بررسی دستی کارمند می‌روند. این بخش را بدون دیدن route انجام نداده‌ام.

## مدل تهدید کوتاه
| تهدید | کنترل | تست |
|---|---|---|
| نشت DB | فقط HMAC با pepper؛ توکن خام هرگز ذخیره نمی‌شود | ✔ |
| سرقت refresh | rotation + reuse ⇒ ابطال خانواده | ✔ |
| رقابت هم‌زمان | CAS اتمیک | ✔ (حافظه‌ای؛ روی PostgreSQL واقعی باید دوباره تست شود) |
| brute-force/stuffing | limiter سه‌کلیدی + قفل وب + MFA ۵ تلاش | ✔ منطق؛ شمارش واقعی وابسته به limiter شما |
| enumeration/timing | پیام عمومی + کف زمان + dummy bcrypt | ✔ پیام و پدینگ؛ dummy bcrypt وابسته به پورت |
| ارتقای نقش | CITIZEN-only در login، MFA، refresh، هر درخواست | ✔ هسته؛ ✘ مسیرهای واقعی |
| IDOR | مالکیت در هر route با `session.userId` | ✘ نیاز به کد واقعی |
| لاگ راز | هسته فقط شناسه/هش می‌دهد | ✔ |

## تغییر لازم در اپ (هنوز انجام نشده)
اپ باید `deviceId` (تصادفی ۱۲۸ بیت، ذخیره در SecureStore، مثلاً با `expo-crypto`) و `platform/appVersion` را در login بفرستد. بدون آن سرور ۴۰۰ می‌دهد.
