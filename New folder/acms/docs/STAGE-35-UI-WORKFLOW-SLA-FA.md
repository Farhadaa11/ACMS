# Stage 35 — بخش اول: پنل UI گردش‌کار، تخصیص و SLA (وضعیت: Partial)

تاریخ: ۲۰۲۶-۱۱-۲۲.

## جدید
- `components/super/WorkflowSlaPanel.tsx`: فهرست پرونده‌های معوق (`GET /api/admin/sla/overdue`)؛ برای هر پرونده تاریخچهٔ اقدامات (`GET /api/admin/requests/[id]/workflow`)، تأیید/بازگشت/رد با دلیل اجباری برای بازگشت و رد و `idempotencyKey` یکتا، تخصیص خودکار (`POST .../assign`، فقط با `case.assign`)، تمدید مهلت (`POST /api/admin/sla/extend`، فقط با `sla.extend`)؛ فهرست تعریف‌های گردش‌کار و انتشار پیش‌نویس (`POST /api/admin/workflows/[id]/publish`، فقط با `workflow.manage`).
- ثبت تب «گردش‌کار، تخصیص و SLA» در `app/super/page.tsx` (مجوز تب: `report.view`).
- همهٔ مجوزها سمت سرور دوباره بررسی می‌شوند؛ UI فقط دکمه‌ها را بر اساس `permissions` پنهان/نمایش می‌دهد.

## وضعیت راستی‌آزمایی
- فقط بررسی نحوی با `tsc` (۰ خطای TS1xxx). `node_modules` و تایپ‌های React/Next در این محیط نبود، پس تایپ‌چک کامل، `next build` و اجرای مرورگری **NOT VERIFIED**.

## هنوز نیست
- فرم ساخت تعریف جدید / ویرایش پیش‌نویس (API آماده است).
- تخصیص دستی با انتخاب کارمند (نیازمند API فهرست کارمندان واجدشرایط).
- متن‌های جدید فقط فارسی‌اند (en/ps ندارند).


---

# Stage 35 — بخش دوم: تخصیص دستی، فرم تعریف گردش‌کار، اعتبارسنجی مرجع گام‌ها (وضعیت: Partial)

تاریخ: ۲۰۲۶-۱۱-۲۲. موارد «هنوز نیست» بخش اول به‌جز ترجمه انجام شد.

## تغییرات
| فایل | تغییر |
|---|---|
| `lib/assignment-core.ts` | `listEligibleWith` + `sortEligible`: همان قاعدهٔ `eligibility` تخصیص، روی داده واقعی؛ بار کاری با **یک** `groupBy` (بدون N+1)، فقط پرونده‌های باز و تخصیص فعال. خروجی فقط `id/fullName/role/load/maxActiveCases/reject`. |
| `app/api/admin/requests/[id]/eligible/route.ts` (جدید) | `GET` فهرست کارمندان قابل تخصیص. `requireRole(STAFF)` ← مجوز `case.assign` ← `limited` ← اعتبارسنجی `skill` ← پرونده در دامنهٔ دید (`sc.where`) ← خواندن داده. فقط خواندنی. |
| `lib/workflow-engine.ts` | `listEligibleAssignees`؛ و `known` (مجوزها، وضعیت‌های پرونده، نقش‌ها بدون CITIZEN) به `adm` داده شد. |
| `lib/workflow-engine-core.ts` | `validateSteps(steps, known?)`: کدهای `UNKNOWN_PERMISSION / UNKNOWN_STATUS / UNKNOWN_ROLE`. بدون `known` رفتار قبلی حفظ است. |
| `lib/workflow-admin-core.ts` | create، replace-draft و **publish** از `d.known` استفاده می‌کنند. |
| `lib/workflow-http.ts` | `fromResult` برای `INVALID_STEPS` فقط `detail` با الگوی `^[A-Z0-9_:,-]{1,400}$` را برمی‌گرداند. |
| `lib/workflow-form-core.ts` (جدید) | `buildSteps`، `explainDetail`، `emptyStep` — منطق خالص فرم. |
| `components/super/WorkflowDefForm.tsx` (جدید) | فرم ساخت تعریف و ویرایش پیش‌نویس (افزودن/حذف/جابه‌جایی گام، مجوز/نقش/وضعیت از فهرست‌های مرجع). |
| `components/super/WorkflowSlaPanel.tsx` | دکمهٔ «تخصیص دستی» (انتخاب کارمند، دلیل رد، «عبور از ظرفیت» فقط برای SUPER_ADMIN/CONSULAR_ADMIN)، «تعریف جدید»، «ویرایش» پیش‌نویس، «پیش‌نویس جدید». |
| `package.json` | سه فایل تست جدید در `npm test`. |

## شکاف سرور که بسته شد
قبلاً `requiredPermission` و `mapsToStatus` فقط طول‌شان بررسی می‌شد؛ غلط املایی گامی می‌ساخت که هیچ‌کس نمی‌توانست تأیید کند یا انتقال وضعیتش رد می‌شد. اکنون در create/replace/publish رد می‌شود.
**اثر روی داده موجود:** نسخه‌های *منتشرشده* تغییر نمی‌کنند. پیش‌نویس‌های موجود که مجوز/وضعیت/نقش نامعتبر دارند تا اصلاح منتشر نمی‌شوند (`INVALID_STEPS`).

## تست‌ها (اجرا شده در این محیط)
| دستور | نتیجه |
|---|---|
| `tsx --test tests/eligible-assignees.test.ts` | ۹ موفق / ۰ ناموفق |
| `tsx --test tests/workflow-step-validation.test.ts` | ۷ / ۰ |
| `tsx --test tests/workflow-form-core.test.ts` | ۶ / ۰ |
| `npm test` (همهٔ فایل‌ها) | ۶۷۵ تست: ۶۷۰ موفق، ۰ ناموفق، **۵ رد‌شده (skip)** — پنج تست تصویر واقعی چون `sharp` نصب نیست |
| `npm run test:infra` (۴ اجرا) | ۱۰۶ + ۱۸ + ۲ + ۵ موفق، ۰ ناموفق |

جهش عمدی: ۱۰ جهش روی کد جدید؛ ۹ مورد توسط تست‌ها گرفته شد. جهش ۵ (افزودن `username/phone` به `select`) **معادل** بود و نشت نمی‌کند چون نگاشت خروجی فیلدها را صراحتاً انتخاب می‌کند؛ نشت‌نکردن با تست «داده حساس نشت نمی‌کند» روی خروجی پوشش داده شده است.
محدودیت: تست‌های `eligible-assignees` با db درون‌حافظه‌اند (مدل Prisma نه PostgreSQL)؛ بخش route فقط **ایستا** است.

## NOT VERIFIED — نیازمند اجرای واقعی در محیط مناسب
- `tsc` کامل / `next build`: `node_modules` و تایپ‌های React/Next نیست. فقط **تجزیهٔ نحوی** فایل‌های تغییرکرده (۰ خطا).
- رفتار فرم‌ها و تخصیص دستی در مرورگر (کلیک، `confirm`، RTL، موبایل).
- `groupBy` با فیلتر رابطه‌ای (`request: { status: { notIn } }`) روی Prisma/PostgreSQL واقعی.
- HTTP: ۴۰۳ بدون مجوز، ۴۰۴ برای پرونده خارج از دامنه، ۴۲۹ — فقط با برنامهٔ در حال اجرا.
- تست‌های `test:engines:pg` / `test:payment:pg`، `prisma migrate deploy`، Docker Compose، Health Check.

## هنوز نیست
- **ترجمهٔ en/ps:** عمداً انجام نشد. هیچ‌یک از پنل‌های `components/super/*` از `useI18n` استفاده نمی‌کنند (رابط کارمندان در کل فقط دری است)؛ افزودن ترجمه فقط به این پنل ناهمگون می‌شد. تصمیم سیاستی است: یا کل پنل‌های کارمندی ترجمه شوند یا همین وضع بماند.
- فرم گام‌ها «ویرایش گام» جداگانه ندارد؛ ذخیره کل گام‌های پیش‌نویس را جایگزین می‌کند (مطابق API `replace-draft`).
- مشاهدهٔ مستقیم: برای پرونده‌های صف مرکزی (`consulateId = null`) فهرست کارمندان همان‌طور که `assignWith` عمل می‌کند از همهٔ شعب است (برای هم‌خوانی حفظ شد؛ فقط مدیر کل چنین پرونده‌ای را می‌بیند).
- سایر بخش‌های UI پرامپت اصلی (داشبوردهای شعبه/مالی/شهروند، گزارش‌ها و…) در این مرحله بازبینی خط‌به‌خط نشدند.

## اصلاحیه (همان روز)
دستورهای اجرای محلی که در پیام تحویل بخش دوم آمد ناقص بود: `prisma/migrations/` در پروژه وجود ندارد، پس `migrate deploy` جدول نمی‌سازد؛ و `npx prisma validate` باید `npm run db:validate:pg` باشد (سه Schema). فهرست درست در `docs/RUN-LOCAL-WINDOWS-FA.md` است. Baseline (Stage 29) هنوز تولید نشده و تا اجرای واقعی `db:baseline:pg` با Prisma CLI نصب‌شده **Blocked** است.
