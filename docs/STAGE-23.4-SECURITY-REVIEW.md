# گزارش Stage 23.4 — رمزنگاری هویت، کنترل انتقال وجه و هم‌زمانی نوبت‌دهی

تاریخ بررسی: 2026-11-16  
مبنای کار: `ACMS-stage23.3-backup-restore-hardening.zip`  
نسخهٔ کاری: استخراج مستقل در `acms_stage23_4_work/project`؛ آرشیوها و پوشه‌های قبلی تغییر داده نشدند.

## یافته‌های پیش از اصلاح

1. `app/api/transfers/route.ts` شمارهٔ مدرک را از پروفایل رمزگشایی و در `Transfer.sender` به‌صورت JSON متن آشکار ذخیره می‌کرد.
2. `scripts/validate-production-env.mjs` وجود `ID_ENC_KEY` و `ID_HASH_KEY` را در Production بررسی نمی‌کرد، با اینکه توابع رمزنگاری در زمان استفاده fail-closed بودند.
3. `app/api/admin/transfers/route.ts` وضعیت انتقال را می‌خواند و سپس با `update` بدون شرط وضعیت قبلی تغییر می‌داد؛ درخواست‌های هم‌زمان می‌توانستند تصمیم‌های مبتنی بر وضعیت قدیمی را اعمال کنند. ارسال به شریک نیز پیش از ثبت وضعیت `SUBMITTED` انجام می‌شد.
4. `lib/appointments-book.ts` از تراکنش `Serializable` و retry برای خطای Prisma `P2034` استفاده می‌کند. این طراحی در کد موجود است اما هنوز روی PostgreSQL واقعی آزمایش نشده است.

## تغییرات اعمال‌شده

- `lib/field-crypto.ts`: context مستقل `Transfer.sender.idNo` اضافه شد.
- `app/api/transfers/route.ts`: شماره مدرک فرستنده پیش از ذخیره در JSON انتقال رمز می‌شود.
- `app/api/admin/transfers/route.ts`: شماره مدرک فقط هنگام پاسخ به کاربر دارای مجوز مالی رمزگشایی می‌شود؛ پیش از ارسال به آداپتور شریک نیز رمزگشایی انجام می‌شود.
- `scripts/encrypt-identity.ts`: backfill انتقال‌های قبلی اضافه شد؛ از `--dry-run` پشتیبانی می‌کند و در اجرای واقعی شماره مدرک‌های ذخیره‌شده در `Transfer.sender` را با context جدید رمز می‌کند یا با کلید جاری دوباره رمز می‌کند. این اسکریپت روی هیچ دیتابیسی در این مرحله اجرا نشده است.
- `scripts/validate-production-env.mjs`: در Production وجود کلیدهای مستقل `ID_ENC_KEY` و `ID_HASH_KEY` با حداقل ۳۲ بایت، و اعتبار ورودی‌های اختیاری `ID_ENC_KEY_PREV` اجباری شد.
- `app/api/admin/transfers/route.ts`: تغییر وضعیت با compare-and-swap بر اساس وضعیت قبلی، همراه با ثبت event و audit در تراکنش انجام می‌شود. ارسال به شریک ابتدا وضعیت `SUBMITTED` را claim می‌کند تا درخواست هم‌زمان نتواند ارسال دوم ایجاد کند. در خطای مبهم شبکه، وضعیت `SUBMITTED` حفظ می‌شود و ارسال خودکار مجدد توصیه نمی‌شود؛ تطبیق دستی لازم است.
- `tests/production-env.test.mjs`: پنج آزمون برای کلیدهای Production اضافه شد.
- `tests/gaps.test.ts`: آزمون context رمزنگاری اختصاصی شناسهٔ فرستنده اضافه شد.
- `package.json`: آزمون جدید به فهرست `npm test` افزوده شد.

## آزمون‌های اجراشده

| فرمان / بررسی | نتیجه |
|---|---|
| `node --test tests/production-env.test.mjs` | 5 passed, 0 failed |
| `node --check scripts/validate-production-env.mjs` | موفق |
| اجرای مستقیم `field-crypto.ts` با Node type stripping | رفت‌وبرگشت رمزنگاری و رد context اشتباه موفق |
| TypeScript `transpileModule` روی فایل‌های تغییرکرده | بدون خطای نحوی |

## آزمون‌های اجرا‌نشده / مسدود

- `npm test`: وابستگی‌ها نصب نیستند و `tsx` موجود نیست.
- `npm run build`: اجرا نشده؛ `node_modules` و lockfile در نسخهٔ مبنا موجود نیستند.
- آزمون API واقعی انتقال وجه و رقابت PATCH: به محیط اجرایی Prisma/DB نیاز دارد و اجرا نشده است.
- اجرای `scripts/encrypt-identity.ts --dry-run`: اجرا نشده؛ به اتصال دیتابیس و کلیدهای واقعی نیاز دارد. هیچ کلیدی از کاربر درخواست یا در این محیط ثبت نشده است.
- اجرای backfill واقعی: عمداً انجام نشده؛ پیش از اجرا باید backup معتبر، بررسی dry-run و تأیید مالک سامانه وجود داشته باشد.
- `scripts/test-booking-concurrency.ts`: اجرا نشده؛ فقط باید روی PostgreSQL staging مستقل و با `--yes-write-test-data` اجرا شود.
- PostgreSQL migration و Backup/Restore واقعی: همچنان تأیید نشده‌اند.

## نکات اجرایی و ریسک باقی‌مانده

- رکوردهای قدیمی `Transfer.sender.idNo` تا زمان اجرای کنترل‌شدهٔ backfill ممکن است هنوز متن آشکار داشته باشند. اجرای backfill نیازمند backup، بررسی `--dry-run` و زمان‌بندی نگهداری است.
- پس از چرخش کلید، `ID_ENC_KEY_PREV` باید تا پایان backfill و راستی‌آزمایی همهٔ داده‌های قدیمی حفظ شود. `ID_HASH_KEY` نباید بدون برنامهٔ مهاجرت blind index تغییر کند.
- پاسخ API مالی همچنان شماره مدرک را برای نقش‌های مجاز نمایش می‌دهد؛ بازبینی least-privilege و ضرورت نمایش آن در UI هنوز لازم است.
- در صورت نتیجهٔ مبهم ارسال به شریک، وضعیت `SUBMITTED` باقی می‌ماند تا از ارسال تکراری جلوگیری شود؛ باید فرایند reconciliation عملیاتی تعریف شود.
- تراکنش Serializable رزرو نوبت تا اجرای آزمون هم‌زمانی روی PostgreSQL واقعی فقط «بررسی کد» است، نه اثبات نبود overbooking.

## وضعیت

**Stage 23.4: اصلاحات کد محدود اعمال شد؛ تأیید عملیاتی ناقص است.**  
**Production: NOT APPROVED.**
