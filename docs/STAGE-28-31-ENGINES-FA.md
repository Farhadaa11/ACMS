# Stage 28 (ممیزی) + پایهٔ Stage 30–32 (Workflow / Assignment / SLA)

**وضعیت: Partial.** منطق اصلی و تست مدلِ آن نوشته شد؛ اجرای واقعی روی PostgreSQL، `tsc`، `prisma validate` و `next build` **NOT VERIFIED — نیازمند اجرای واقعی در محیط مناسب** (محیط بدون شبکه/Docker/PostgreSQL/node_modules).

## یافته‌های ممیزی
- `package-lock.json` و `prisma/migrations` وجود ندارند. `schema.prisma` و `schema.postgres.prisma` به‌جز هدر datasource یکسان‌اند (diff).
- Stage 27 فقط ثبت ۹ تست در `npm test` بود؛ Workflow/Assignment/SLA سازمانی وجود نداشت.

## تغییرات
- `lib/workflow-engine-core.ts`: اعتبارسنجی گام‌ها، `decide` (مجوز، نقش، تأییدکنندهٔ متمایز، دلیل اجباری رد/بازگشت، بدون پرش)، `performActionWith` (تراکنش Serializable، قفل خوش‌بینانه با `rev`، idempotencyKey، همگام‌سازی وضعیت پرونده و `RequestEvent` در همان تراکنش).
- `lib/assignment-core.ts`: واجدشرایط بودن (فعال/نقش/شعبه/بخش/تخصص/ظرفیت)، انتخاب متعادل، `assignWith` (بار واقعی از `RequestAssignment` با پرونده‌های باز، تاریخچهٔ تخصیص، مجوز، دلیل).
- `lib/sla-engine-core.ts`: ساعت کاری با منطقهٔ زمانی معتبر و تعطیلی هفته، وضعیت، تمدید با دلیل/مجوز/سقف، `scanSla` با `dedupeKey`.
- `lib/workflow-engine.ts`: اتصال به `db`، `withSerializableRetry` و `canMoveRequest` (بدون تست؛ تایپ‌چک نشده).
- `prisma/schema.prisma` و `schema.postgres.prisma`: ۸ مدل جدید + `ConsularRequest.assignments` + `User.maxActiveCases/skills` (افزایشی، با default).
- `prisma/postgres-constraints/004_workflow_assignment_sla.sql`، `tests/engines.test.ts` (۱۷ تست، در `npm test`).

## تست (واقعی)
- `node --test tests/engines.test.ts`: ۱۷ موفق، ۰ ناموفق. با ۳ جهش عمدی (حذف قفل `rev`، حذف تأییدکنندهٔ متمایز، حذف idempotency) به‌ترتیب ۴، ۱ و ۱ تست رد شد.
- `node --test tests/*.test.mjs`: ۱۲۳ موفق، ۰ ناموفق. ابتدا ۱ تست رد شد (`tests/db-schema-core.test.mjs` تعداد مدل را روی ۵۴ پین کرده بود)؛ چون ۸ مدل عمداً اضافه شد، پین به ۶۲ به‌روز شد و دوباره اجرا شد.
- این تست‌ها **مدل درون‌حافظه** هستند، نه PostgreSQL.

## باقی‌مانده
1. API routeها (ایجاد/انتشار Workflow، اقدام، تخصیص، تمدید SLA، job اسکن SLA) و UI — Stage 35.
2. ویرایش نسخهٔ DRAFT و انتشار (فقط `canEditVersion` و تریگر SQL هست؛ سرویس انتشار هنوز نیست).
3. `prisma validate/generate`، `migrate`، اجرای 004 و تست رقابتی واقعی روی PostgreSQL.
4. `schema.sqlite-source.prisma` به‌روز نشده (فقط منبع مهاجرت).
5. Audit Trail (`audit-chain`) هنوز به این اقدامات وصل نشده؛ مجوزهای `req.review/req.approve/req.final` نمونه‌اند و باید به `PERMISSIONS` در `rbac-core.ts` نگاشت شوند.

---
## به‌روزرسانی ۲ — مدیریت، API و SLA عملیاتی (Stage 30–32، ادامه)
**وضعیت: Partial.** `tsc`، `eslint`، `prisma validate/generate`، `next build`، تست HTTP و PostgreSQL **NOT VERIFIED**.

### جدید
- `lib/workflow-admin-core.ts`: تعریف، ویرایش پیش‌نویس، پیش‌نویس جدید از آخرین نسخه، انتشار (نسخهٔ قبلی RETIRED)، شروع نمونه برای پرونده (آخرین نسخهٔ منتشرشده، مهلت گام اول)، تمدید SLA (تاریخچه + رویداد + ممیزی)، اسکن SLA با dedupeKey. همه در تراکنش Serializable با کنترل دامنهٔ شعبه.
- `lib/workflow-http.ts`: نگاشت کد خطا → HTTP/پیام عمومی (بدون جزئیات فنی)، rate limit.
- routeها: `POST/GET /api/admin/workflows`، `POST /api/admin/workflows/[id]/publish`، `GET/POST /api/admin/requests/[id]/workflow` (start/action)، `GET/POST /api/admin/requests/[id]/assign`، `POST /api/admin/sla/extend`، `GET /api/admin/sla/overdue`، `GET|POST /api/cron/sla-steps` (CRON_SECRET).
- مجوزهای جدید در `rbac-core.ts`: `workflow.manage` (CONSULAR_ADMIN و SUPER_ADMIN)، `case.assign` و `sla.extend` (CONSULAR_ADMIN، DEPT_MANAGER، SUPER_ADMIN). گام‌های Workflow باید از مجوزهای موجود مانند `case.review`/`case.approve` استفاده کنند.
- ممیزی (`writeAuditTx`) هم‌تراکنشی در اقدام Workflow، تخصیص، تعریف/انتشار، شروع و تمدید.
- SLA قدیمی پرونده (`/api/cron/sla`، بر پایهٔ `Service.estimatedDays`) دست‌نخورده ماند؛ SLA مرحله‌ای جداست.

### تست (واقعی، مدل درون‌حافظه)
- `node --test tests/workflow-admin.test.ts tests/engines.test.ts`: ۲۵ موفق، ۰ ناموفق (۸ تست جدید: انتشار/تغییرناپذیری، نسخه‌دهی، شروع، تمدید، اسکن تکرارپذیر، wiring ایستا).
- جهش عمدی: حذف قفل نسخهٔ منتشرشده، حذف مدیریت P2002 اسکن، حذف `...sc.where` از route تمدید → هرکدام ۱ تست را رد کرد.
- `tests/api-route-guards.test.ts` زیر `node --test` به‌دلیل `__dirname` اجرا نمی‌شود (نیازمند `tsx`، NOT VERIFIED)؛ منطق آن برای ۷ route جدید دستی شبیه‌سازی شد و همه guard دارند.
- `node --test tests/*.test.mjs`: ۱۲۳ موفق، ۰ ناموفق.

### باقی‌مانده
1. UI (داشبورد Workflow/Assignment/SLA، گزارش عملکرد کارکنان) — Stage 35.
2. تست HTTP با دو حساب واقعی (BOLA)، تست Integration/رقابتی روی PostgreSQL، اجرای 004.sql.
3. تایپ‌چک و lint؛ i18n متن‌های جدید (فعلاً فارسی).
4. گزارش عملکرد کارکنان، اعلان هشدار SLA به کاربر (فعلاً فقط `SlaEvent`).
5. در `i18n:audit` و `final-readiness` اثر مدل‌ها/routeهای جدید بررسی نشده.
