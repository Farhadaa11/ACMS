# مرحله ۲۳.۸ — آماده‌سازی امن تولید Lockfile

## هدف

این مرحله مسیر تولید و اعتبارسنجی `package-lock.json` را به پروژه اضافه می‌کند. خود Lockfile فقط از روی `package.json` واقعی و با دریافت metadata و نسخه‌های دقیق بسته‌ها از npm registry قابل تولید است؛ این مرحله هیچ نسخه یا hashای را حدس نمی‌زند.

## فرمان تولید

در محیط توسعه یا staging مستقل که به registry تنظیم‌شده npm دسترسی دارد:

```bash
npm run lockfile:generate
```

اسکریپت ابتدا registry را بررسی می‌کند، سپس این فرمان را اجرا می‌کند:

```bash
npm install --package-lock-only --ignore-scripts --no-audit --no-fund
```

پس از تولید، موارد زیر را بررسی می‌کند:

- lockfileVersion پشتیبانی‌شده؛
- تطابق نام و نسخه ریشه؛
- تطابق دقیق dependencies و devDependencies با package.json؛
- وجود نسخه دقیق، URL منبع و integrity hash برای تمام وابستگی‌های مستقیم.

اگر Lockfile موجود باشد، آن را اعتبارسنجی می‌کند و هرگز خودکار بازنویسی نمی‌کند. اگر registry در دسترس نباشد یا تولید/اعتبارسنجی شکست بخورد، اسکریپت با خطا متوقف می‌شود و Lockfile ناقص باقی نمی‌گذارد.

## گام‌های پس از تولید

پس از انتقال Lockfile معتبر به محیط clean و غیر Production:

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm run test:infra
npm test
npm run build
npm run readiness
```

`npm ci` فقط پس از تولید و بازبینی Lockfile معتبر اجرا شود. اجرای تست و Build باید جداگانه ثبت شود؛ موفقیت تولید Lockfile به‌تنهایی به معنی آمادگی PostgreSQL یا Production نیست.

## محدودیت اجرای فعلی

در محیط فعلی، DNS و اتصال خروجی به `registry.npmjs.org` در دسترس نیست و کش npm نیز metadata لازم را ندارد. بنابراین Lockfile واقعی در این محیط تولید نشده است. فرمان جدید پس از فراهم‌شدن دسترسی registry قابل اجراست.

## مرز ایمنی

- هیچ اتصال یا تغییری در Production انجام نمی‌شود.
- هیچ migration یا انتقال داده‌ای اجرا نمی‌شود.
- `npm install` هنگام تولید Lockfile با `--ignore-scripts` اجرا می‌شود.
- Lockfile حدسی، ناقص یا ساختگی پذیرفته نمی‌شود.
