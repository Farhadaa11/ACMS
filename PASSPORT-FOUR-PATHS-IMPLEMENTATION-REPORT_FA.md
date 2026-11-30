# گزارش پیاده‌سازی مسیرهای چهارگانه پاسپورت ACMS

## مبنای پروژه
آرشیو موجود با نام ACMS-stage59-comprehensive.zip استخراج شد؛ محتویات آن در runtime با نام پوشه ACMS-stage50B قرار دارد. بنابراین نسخه پایه در این محیط Stage50B است و Stage59/Stage60 کامل در دسترس نبود. Patch شاهد/آمایش Stage60 نیز با فایل‌های lib و صفحه مدارک و تست‌های آن ادغام شد.


## تغییرات انجام‌شده
- `lib/passport-paths-core.ts`: تعریف چهار مسیر ثابت P01 تا P04، فیلدها، چک‌لیست مدارک، قواعد اعتبارسنجی و workflow اولیه.
- `app/passport/page.tsx`: UI انتخاب چهار مسیر، فرم پویا، مدیریت اعضای خانوار، ذخیره پیش‌نویس، بارگذاری مدارک با API موجود و ارسال برای بررسی.
- `app/api/passport/applications/route.ts`: API احراز شهروند، rate limit، ایجاد پیش‌نویس با کد مسیر در formData، ایجاد ردیف اعضای خانواده برای مسیرهای خانواری و ارجاع identityReview=PENDING برای مسیر تثبیت هویت.
- `app/api/passport/applications/[id]/route.ts`: ویرایش پیش‌نویس متعلق به شهروند، بررسی مدارک هنگام ارسال، کنترل تعداد مدارک اقامت اعضا و جلوگیری از ارسال پرونده ناقص؛ مسیر تثبیت هویت به وضعیت IDENTITY_REVIEW می‌رود.
- `prisma/schema.prisma`: مدل PassportFamilyMemberApplication و رابطه آن با ConsularRequest.
- `prisma/migrations/20261128123000_passport_family_members/migration.sql`: ایجاد جدول عضو پرونده پاسپورت.
- `tests/passport-paths-core.test.ts`: تست قواعد مسیرها.
- `package.json`: اسکریپت test:passport و test:witness.
- Patch Stage60 witness/Amayesh/family-tazkira ادغام شد: service-docs-core، forms، consular-units-core، صفحه مدارک و تست‌ها.

## قواعد
- P01 و P03 در ثبت اولیه تذکره شخصی اجباری نمی‌خواهند.
- P02 مدارک تثبیت هویت و اقامت را هنگام ارسال می‌خواهد و مسیر بررسی تخصصی را فعال می‌کند.
- P03 اعضا به‌صورت ردیف‌های مستقل PassportFamilyMemberApplication ذخیره می‌شوند؛ وضعیت عضو در این مدل مستقل است.
- P04 تذکره و اقامت و عکس لازم دارد؛ تذکره کاغذی بدون تأییدیه MFA قابل ارسال نیست.
- مدارک با API فعلی `/api/documents` بارگذاری می‌شوند.

## تست واقعی انجام‌شده
- TypeScript core با کامپایلر global به JavaScript کامپایل شد.
- 5 assertion دستی با Node اجرا شد: تعداد مسیرها، پذیرش P01 بدون تذکره شخصی، بررسی تخصصی P02، ثبت اعضای P03 بدون تذکره شخصی و رد تذکره کاغذی بدون تأییدیه. نتیجه: 5/5 passed.
- بررسی parse/syntax با `tsc --noEmit` انجام شد و خطای syntax در فایل‌های جدید/اصلاح‌شده گزارش نشد.

## تست‌های انجام‌نشده / محدودیت‌ها
- نصب npm dependencies با `npm install --ignore-scripts --no-audit --no-fund` در محیط به timeout خورد؛ `node_modules` موجود نبود.
- بنابراین تست TSX، تست‌های `tsx`، Prisma generate/validate، migration، lint و production build اجرا نشده‌اند.
- ارتباط مدارک بارگذاری‌شده با هر عضو خانواده هنوز در Document model جداگانه پیاده نشده؛ مسیر P03 مدارک اقامت را با تعداد مورد انتظار کنترل می‌کند، اما association دقیق هر فایل به member application نیاز به توسعه بعدی دارد.
- مسیر P02 به صف وضعیت `IDENTITY_REVIEW` و `identityReview=PENDING` ارسال می‌شود؛ تخصیص خودکار به کارمند تخصصی با ظرفیت/skills در این نسخه پیاده نشده.
- مسیرهای چهارگانه هنوز به صدور پاسپورت واقعی، دستگاه بایومتریک، سرویس دولتی یا پرداخت اختصاصی پاسپورت متصل نشده‌اند.
- آرشیو پایه موجود در این محیط Stage50B بود، نه Stage59 کامل؛ این خروجی را نباید به‌عنوان ادغام کامل روی Stage59/Stage60 اصلی تلقی کرد.
