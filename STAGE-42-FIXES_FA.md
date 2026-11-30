# مرحلهٔ ۴۲ — بستن بخشی از موارد باقی‌ماندهٔ Stage 41

## انجام‌شده و با آزمون واحد تأیید‌شده (۲۳ آزمون روی ۴ فایل، همه گذشت)
- `lib/consular-units-core.ts`: کارت آمایش برای سند رفت‌وبرگشت دانشجویی الزامی شد؛ تابع `checkStudentDocSet` (سه مدرک الزامی، آمایش فقط یک‌بار، غیردانشجو معاف)؛ «کارت آمایش» به فهرست برگهٔ نوبت اضافه شد.
- `lib/document-review-core.ts`: `canLeaveDocumentReview` — عبور از مرحلهٔ بازبینی فقط با تأیید همهٔ مدارک الزامی.
- `lib/device-gateway-core.ts`: `NonceStore` با claim اتمی و `authenticateDeviceAsync`؛ خطای ذخیره‌گاه = رد (fail-closed).
- `tests/document-review-gate.test.ts` جدید و در `npm test` ثبت شد.

## انجام‌شده ولی تست‌نشده (node_modules و شبکه در این محیط نبود)
- `lib/device-http.ts` به `authenticateDeviceAsync` وصل شد (رفتار فعلی همان حافظهٔ یک instance). typecheck و اجرای واقعی انجام نشده.

## هنوز انجام نشده
- اتصال `canLeaveDocumentReview` و `checkStudentDocSet` به مسیر واقعی تغییر وضعیت پرونده (فقط هستهٔ خالص آماده است).
- نگاشت نام‌های `AMAYESH / UNIVERSITY_LETTER / STUDENT_CARD` به documentType واقعی پایگاه داده تأیید نشده.
- NonceStore مبتنی بر DB/Redis و جدول بیومتریک با retention (نیاز به مدل و migration).
- دکمهٔ چاپ برگهٔ نوبت در داشبورد، فرم‌های جزئی پاسپورت، سخت‌افزار واقعی، PostgreSQL، `prisma validate`، `next build`، lint.
