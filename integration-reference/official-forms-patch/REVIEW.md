# بررسی acms-official-forms-patch

## چه چیزی بررسی شد
۵ فایل: `app/api/requests/official/route.ts`، `lib/official-forms/registry.ts`، `lib/service-docs-core.ts`، `tests/official-form-absentee.test.ts`، `package.json` (package.json خودِ سامانهٔ وب).
**اجرا نشد:** route، registry و تست absentee، چون به ماژول‌هایی وابسته‌اند که در patch نیستند (`overlay-core`, `data-map`, `state-core`, `photo-core`, `signature-core`, `pdf-renderer`, `forms-generated`, `passport`, `inheritance`, `generic`, `lib/db`, `lib/auth`, `lib/access`, `lib/docs` ...). فقط `service-docs-core.ts` مستقل است و تست شد.

## نتایج اجراشده (✔ تأییدشده با اجرا)
1. **`tests/service-docs-core.test.ts` (جدید):** ۱۲ تست سبز (fail-closed برای خدمت ناشناخته، مدرک مشروط، آخرین نسخه، وضعیت ناشناخته ⇒ PENDING نه APPROVED، readiness مالی/کارمند، readyToSubmit).
2. **ناهماهنگی registry ↔ checklist** (دو تست `todo`، عمداً قرمز نگه داشته شده تا پنهان نشود):
   - ۶ خدمت دارای فرم رسمی فهرست مدارک اختصاصی ندارند و به `OTHER` برمی‌گردند: `CELIBACY, CONFESSION, CHARACTER_CERT, NO_PASSPORT, TAZKIRA_TRANSLATION, ENTRY_PERMIT`.
   - فرم رسمی عکس را `REQUIRED` می‌داند ولی checklist الزام `PHOTO` ندارد: `TAZKIRA, CELIBACY, CHARACTER_CERT, ENTRY_PERMIT`. (احتمالاً از طریق `officialBlockers` جلوی تولید فرم گرفته می‌شود و `SIGNED_FORM` پر نمی‌شود، اما `state-core` را ندیده‌ام؛ در هر حال متقاضی در checklist نمی‌بیند که عکس لازم است.)
   - `MARRIAGE`: checklist عکس را الزامی می‌کند ولی فرم رسمی کادر عکس ندارد (`photo: NONE`) — باید عمدی بودنش تأیید شود.
3. **`npm test` شش فایل تست را اجرا نمی‌کند** (فقط در اسکریپت‌های جدا هستند): `passport-paths-core`, `witness-rules`, `audit-lock-sql`, `engines-integration-guard`, `engines-postgres.integration`, `payment-postgres.integration`. سبزبودن `npm test` این‌ها را پوشش نمی‌دهد.
4. **توضیح و رفتار مالی نمی‌خوانند:** کامنت بالای `FINANCE_VISIBLE_CATEGORIES` می‌گوید مالی فقط فرم/عکس/رسید را می‌بیند، ولی کد همهٔ دسته‌ها (تذکره، پاسپورت، مدرک خانوادگی...) را به مالی نشان می‌دهد (با ذکر «تصمیم مالک سامانه»). این با اصل حداقل دسترسی (Directive §25–26) مغایر است؛ کامنت باید اصلاح یا رفتار محدود شود. تصمیم با شماست.

## مشاهدات از خواندن کد (✘ اجرا نشده؛ باید در مخزن کامل راستی‌آزمایی شود)
5. `mutate()` با `where: { formData: prevJson }` کار می‌کند و `prev = full.formData || '{}'`. اگر ستون `formData` در دیتابیس می‌تواند `NULL` باشد، شرط هرگز برقرار نمی‌شود و هر عمل برای آن پرونده ۴۰۹ می‌دهد.
6. `audit(...).catch(() => {})` در امضا، تأیید عکس، ثبت ردیف و تولید فرم: اگر audit شکست بخورد، عمل حساس بدون سابقه انجام می‌شود. (در همین سامانه تست‌های `audit-atomicity` وجود دارد؛ این route از آن الگو پیروی نمی‌کند.)
7. تولید PDF با مرورگر headless داخل خود درخواست HTTP انجام می‌شود (Directive §35: پردازش سنگین نباید API را مسدود کند). برای بار زیاد باید به job پس‌زمینه برود.
8. `rollbackGeneratedDocument` ردیف Document را حذف می‌کند و رد audit نمی‌گذارد (فقط در مسیر شکست؛ احتمال کم ولی بی‌سابقه).
9. فهرست مدارک در `SERVICE_DOC_SLOTS` پیش‌فرض اولیه است (خود فایل می‌گوید باید با دستورالعمل رسمی تطبیق شود) ولی علامت قابل‌خواندن توسط ماشین ندارد. طبق §5 هر مورد تأییدنشده باید `UNVERIFIED / NEEDS ADMIN APPROVAL` باشد؛ پیشنهاد: فیلد `verified: boolean` به `Slot`.
10. **موبایل:** در اپ اندروید هیچ صفحه‌ای برای عکس/امضا/تولید فرم رسمی نیست. route شما مبتنی بر `getSession()` است، پس بعد از اتصال Bearer (`session-bridge.md`) برای موبایل هم کار می‌کند؛ ولی `GET` فرم HTML برمی‌گرداند (در اپ باید WebView محدود یا مسیر JSON/PDF باشد). `GET ?status=1` از قبل JSON است.

## ادغام
فایل‌ها را بدون تغییر در همان مسیرها کپی کنید؛ `tests/service-docs-core.test.ts` را به اسکریپت `test` اضافه کنید. من فایل‌های شما را دستکاری نکردم.
