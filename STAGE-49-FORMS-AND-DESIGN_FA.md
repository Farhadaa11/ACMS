# مرحلهٔ ۴۹ — نقشهٔ ۱۳ فرم رسمی باقی‌مانده + بازطراحی پنل متقاضی

## تکمیل‌شده و تست‌شده (واقعاً اجرا شد)
- نقشهٔ میدانی ۱۳ فرم (۰۲ تا ۱۵ به‌جز ۰۱ و ۰۸ که از قبل بودند) برای دری، پشتو و انگلیسی؛ مختصات از خود PDFهای رسمی با pdfplumber استخراج شد (خطوط نقطه‌چین، تیک‌خانه‌ها، شبکهٔ جدول‌ها، کادر عکس/امضا/اثر انگشت).
- تست node:test (۴ تست) سبز: کلیدهای سه زبان یکی‌اند، کادر عکس ۴×۵ است، هر فرم کادر امضا و نام اقرارکننده دارد، مختصات داخل A4 و بدون تکرار.
- رندر واقعی با Chromium روی دادهٔ آزمایشی: فرم‌های ازدواج، تثبیت هویت (جدول + کادر چندخطی) و اجازهٔ ورود (دری) چشمی بررسی شدند و روی خطوط فرم اصلی می‌نشینند.
- type-check کل ماژول official-forms: بدون خطا در فایل‌های جدید (فقط خطای نبودِ @types/node در فایل‌های قدیمی همین محیط).

## پیاده‌سازی‌شده ولی تست‌نشده
- رندر بصری پشتو و بقیهٔ فرم‌ها (ساختار پشتو با انگلیسی تست شد، ولی تصویر همهٔ ۱۳ فرم × ۳ زبان دیده نشد).
- بیلد Next/Prisma و چاپ PDF واقعی روی پروژهٔ شما.
- بازطراحی OfficialFormPanel.tsx (فقط syntax بررسی شد).

## نیازمند اطلاعات/تصمیم
- شش فرم کدِ خدمت در seed ندارند. کدهای زیر پیشنهادی‌اند و باید با Service.code واقعی یکی شوند یا خدمت اضافه شود:
  CELIBACY، CONFESSION، CHARACTER_CERT، NO_PASSPORT، TAZKIRA_TRANSLATION، ENTRY_PERMIT.
- کدهای موجود که نگاشت شدند: TAZKIRA، POWER_OF_ATTORNEY، ATTESTATION، MARRIAGE، BIRTH، IDENTITY_VERIFY، DECEASED_TRANSFER.
- فرم‌های عکس‌دار (REQUIRED): تذکره، مجردی، تثبیت هویت، حسن سلوک، اجازهٔ ورود.
- کلیدهای جدید (مثل groomName، agentName، fatherFull…، targetLang، volumePage…) باید در طرح فیلدهای همان خدمت (lib/forms) وجود داشته باشند تا از فرم خدمت به فرم رسمی بیایند؛ fullName و idNo در data-map از پروفایل پر می‌شوند.

## فایل‌ها
lib/official-forms/forms-generated.ts (جدید)، registry.ts و data-map.ts (تغییر)، overlay-core.ts (طراحی خروجی)، components/OfficialFormPanel.tsx (طراحی صفحهٔ متقاضی)، tests/official-forms-generated.test.ts (جدید)، tools/official-forms-gen/* (اسکریپت تولید؛ با تغییر PDF دوباره اجرا می‌شود).
