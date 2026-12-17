# ACMS Stage 23.22 — بازبینی کامل لایهٔ دیتابیس (مبنا: Stage 23.21)

محیط: sandbox بدون شبکه. PostgreSQL، ClamAV، Prisma CLI و node_modules در دسترس نبود.
بنابراین این بازبینی **ایستا + اجرای تست‌های بدون وابستگی** است. هیچ Migration یا اتصال Production انجام نشد و هیچ Secret ثبت نشد.

## وضعیت
| بخش | وضعیت |
|---|---|
| بازبینی schema (۵۱ مدل، ۲۵ رابطه) | PASS (ایستا) |
| تطابق schema SQLite/PostgreSQL | PASS |
| بازبینی routeها (۸۲ route)، SQL خام، تراکنش‌ها | PASS پس از اصلاحات زیر |
| تست‌ها: `npm test` | ۳۵۸ تست، ۳۵۳ پاس، ۰ شکست، ۵ skip (نبود sharp) |
| `test:infra` | همه پاس |
| اجرای Migration/Baseline روی PostgreSQL | **BLOCKED** |
| `package-lock.json`، `npm audit`، `tsc`، build، lint | **BLOCKED** |

## اصلاحات انجام‌شده
1. **۱۷ ایندکس جدید** (فقط افزودنی، بدون تغییر داده) در `schema.prisma` و `schema.postgres.prisma`، بر اساس کوئری‌های واقعی کد:
   User(consulateId، departmentId)، Appointment(slotId+status، requestId)، ConsularRequest(userId+createdAt)، Payment(invoiceId)، Document(requestId)، RequestEvent(requestId+createdAt)، AuditLog(userId)، Tariff(consulateId)، SecurityEvent(userId)، BiometricEvidence(familyMemberId)، TransferEvent(transferId)، Transfer(partnerId)، Consulate(parentId)، HistoryItem(periodId)، ConsulateJurisdiction(consulateId).
   چون هنوز Baseline ساخته نشده، همین الان بدون هزینه وارد Baseline می‌شوند.
2. **`admin/requests/identity-review`**: ادعای وضعیت، رویداد، تغییر وضعیت کاربر و Audit اکنون در **یک تراکنش** هستند. قبلاً Audit با `.catch(()=>{})` بی‌صدا نادیده گرفته می‌شد؛ اکنون fail-closed است (`writeAuditTx`).
3. **`cron/sla`**: claim، رویداد و Audit اتمی شد. قبلاً اگر ساخت رویداد پس از claim شکست می‌خورد، هشدار SLA برای همیشه گم می‌شد.
4. **`auth/register`**: ساخت کاربر و اتصال شاهد بیومتریک اتمی شد. قبلاً شکست اتصال با `.catch` پنهان می‌شد و شاهد یتیم می‌ماند.

فایل‌های تغییرکرده: `prisma/schema.prisma`، `prisma/schema.postgres.prisma`، `app/api/admin/requests/identity-review/route.ts`، `app/api/cron/sla/route.ts`، `app/api/auth/register/route.ts`.
افزوده‌شده: این گزارش و `docs/evidence-23.22/`.

## تأیید شده سالم
- رزرو نوبت: تراکنش Serializable با retry (مناسب PostgreSQL).
- زنجیرهٔ Audit: advisory lock تراکنشی، `createdAt` یکنوا.
- SQL خام: پارامتری (`$1`)، بدون الحاق ورودی کاربر؛ تنها استثنا `VACUUM INTO` (فقط SQLite، مسیر ساخته‌شده توسط سرور و escape‌شده).
- اسکریپت انتقال SQLite→PG: همهٔ مدل‌ها را از schema می‌خواند، ترتیب وابستگی، یک تراکنش، شمارش ردیف، پیش‌شرط migration history.
- Baseline از `prisma migrate diff --from-empty` (بدون اتصال به DB).
- routeها: همهٔ routeهایی که guard مستقیم نداشتند یا عمومی‌اند (rate-limit دارند) یا guard خاص دارند (`requireAfghanCitizen`، تأیید callback درگاه، `CRON_SECRET`).

## یافته‌های باز (تغییر ندادم؛ نیاز به تصمیم شما و تست روی PostgreSQL)
1. **۵۳ فیلد `…Id` بدون Foreign Key واقعی** (مثلاً Notification.userId، Message.userId، Attendance.userId، OTPVerification.userId، AssignmentHistory.*، Appointment.requestId، ConsularRequest.consulateId، Payment.invoiceId…). یعنی دیتابیس جلوی رکورد یتیم را نمی‌گیرد. افزودن ~۴۰ رابطه بدون PostgreSQL واقعی خطرناک است و ممکن است داده موجود را نقض کند. پیشنهاد: مرحله‌ای، ابتدا یک کوئری شمارش یتیم‌ها روی Staging، سپس رابطه‌ها با `onDelete` مشخص، مدل به مدل.
2. **`api/seo/redirect`** بدون احراز هویت و بدون rate-limit در هر GET یک `UPDATE hits` می‌زند (تقویت نوشتن روی DB). پیشنهاد: شمارش hit به‌صورت دسته‌ای/نمونه‌گیری یا rate-limit. چون middleware خودش از همین endpoint استفاده می‌کند، بدون تست تغییرش ندادم.
3. **بکاپ PostgreSQL از `/api/admin/backup`** کل خروجی `pg_dump` را در حافظه جمع می‌کند و روی وب‌سرور به باینری `pg_dump` نیاز دارد. برای دیتابیس بزرگ از `npm run backup:pg` (stream) استفاده کنید.
4. **وابستگی‌ها** در `package.json` (`sharp 0.35.5`، `zod 4.6.7`، `postcss 8.5.23`، `next 15.5.29`) بدون registry قابل تأیید نیستند؛ اگر نسخه‌ای وجود نداشته باشد `npm install` شکست می‌خورد.
5. `tsc` و `build` هنوز اجرا نشده‌اند؛ تغییرات من فقط از نظر نحوی بررسی شد، نه type-check کامل.
6. ترجمهٔ پشتو پیش‌نویس است و نیاز به بازبینی گویشور بومی دارد.

## دستورات اجراشده
`npm test`، `npm run test:infra`، `node scripts/final-readiness.mjs`، `schema_check.py` (تحلیل‌گر ایستای schema، در docs/evidence-23.22)، بررسی نحوی با `tsc --noResolve`.

Production ممنوع تا تأیید صریح مالک و رفع مسدودکننده‌ها.
