# گزارش حسابرسی معماری چندکنسولی ACMS

**تاریخ:** ۱۴۰۵/۰۹/۱۱  
**نسخه:** ۱.۰  
**وضعیت:** حسابرسی فاز ۱ — فقط خواندنی

## خلاصه اجرایی

این گزارش نتیجه حسابرسی جامع سیستم فعلی ACMS برای آماده‌سازی جهت پشتیبانی از چند سفارت/کنسولگری مستقل (تهران، مشهد، زاهدان) است. سیستم فعلی دارای پایه‌های مناسبی برای multi-tenancy است اما نیازمند تغییرات ساختاری در چند حوزه کلیدی می‌باشد.

## ۱. معماری فعلی

### ۱.۱ ساختار مخزن‌ها

**مخزن وب/بک‌اند:** `C:\Users\PC\Desktop\New folder\ACMS-STAGE64.28`
- Next.js 15.5.29 با App Router
- Prisma ORM (PostgreSQL در production، SQLite در توسعه)
- احراز هویت JWT (کوکی برای وب، Bearer token برای موبایل)
- RBAC مبتنی بر نقش + مجوزهای سفارشی

**مخزن اندروید:** `C:\Users\PC\Desktop\New folder\New folder (7)\android-app`
- Expo SDK 54 / React Native 0.81.5
- استفاده از همان API بک‌اند وب (بدون بک‌اند جداگانه)
- احراز هویت موبایل با توکن‌های access/refresh

### ۱.۲ تغییرات محلی موجود (Git Status)

**وب:** ۲۷ فایل تغییر یافته، ۵ فایل جدید (از جمله تست‌های human-referral و mobile-security)
**اندروید:** ۲۶ فایل تغییر یافته، ۵ فایل جدید (فونت‌ها، mediaSources)

⚠️ **تمام تغییرات محلی حفظ شده‌اند** — هیچ عملیات مخرب Git اجرا نشده است.

## ۲. مدل داده فعلی

### ۲.۱ مدل‌های کلیدی

| مدل | توضیح | وضعیت multi-tenancy |
|-----|-------|---------------------|
| `User` | کاربر با `role`, `consulateId`, `departmentId` | ✅ دارای consulateId |
| `Consulate` | سفارت/کنسولگری با سلسله‌مراتب parent/children | ✅ پشتیبانی از درخت سازمانی |
| `Service` | خدمت کنسولی (۱۵ خدمت در seed) | ⚠️ بدون consulateId مستقیم |
| `ConsulateService` | رابطه many-to-many بین Consulate و Service | ✅ جدول واسط موجود |
| `ConsularRequest` | درخواست شهروند | ✅ دارای `consulateId` و `serviceId` |
| `Department` | بخش سازمانی (کد یکتا) | ⚠️ مستقل از consulate |
| `Tariff` | تعرفه خدمت | ✅ دارای `consulateId` اختیاری |
| `Invoice` | صورتحساب | ✅ از طریق request |

### ۲.۲ روابط سازمانی

```
Consulate (سفارت تهران)
└── children: Consulate[]
    ├── کنسولگری مشهد (MHD)
    ├── کنسولگری زاهدان (ZAH)
    ├── کنسولگری اصفهان (IFN)
    └── کنسولگری بندرعباس (BND)

User ──consulateId──> Consulate
User ──departmentId──> Department
Service ──departmentId──> Department
ConsulateService (unique: consulateId + serviceId)
ConsularRequest ──consulateId──> Consulate
ConsularRequest ──serviceId──> Service
```

## ۳. سیستم RBAC فعلی

### ۳.۱ نقش‌ها (۱۳ نقش)

از `lib/rbac-core.ts`:

| نقش | دامنه دید | توضیح |
|-----|----------|-------|
| `SUPER_ADMIN` | GLOBAL | مدیر کل سیستم |
| `IT_ADMIN` | NONE (فنی) | مدیر فناوری اطلاعات — بدون دسترسی به پرونده |
| `CONSULAR_ADMIN` | BRANCH | مدیر کنسولگری — یک شعبه |
| `DEPT_MANAGER` | DEPARTMENT | مدیر بخش |
| `OFFICER` | DEPARTMENT | کارمند عمومی |
| `PASSPORT_OFFICER` | DEPARTMENT (PASSPORT) | متخصص پاسپورت |
| `MEDIA_OFFICER` | DEPARTMENT (MEDIA) | متخصص تصاویر/ویدئو |
| `MARRIAGE_OFFICER` | DEPARTMENT (MARRIAGE) | متخصص ازدواج |
| `STUDENT_OFFICER` | DEPARTMENT (STUDENT) | متخصص دانشجویی |
| `DOCUMENTS_OFFICER` | DEPARTMENT (ATTESTATION) | متخصص اسناد |
| `FINANCE` | BRANCH (اگر consulateId داشته باشد) | مسئول مالی |
| `SUPPORT_OFFICER` | NONE | پشتیبانی |
| `CITIZEN` | NONE | شهروند |

### ۳.۲ مجوزها (۳۱ مجوز)

**دسته‌بندی:**
- مالی: `rate.view/manage`, `tariff.view/manage/discount`, `invoice.view/issue`, `finance.view/approve`
- پرونده: `case.review`, `case.approve`, `case.assign`, `export.data`
- مدیریت: `users.manage`, `staff.manage`, `branch.view/manage`, `report.view`
- فنی: `it.manage`, `it.logs`, `it.users`, `security.manage`, `ticket.manage`, `messenger.manage`
- workflow: `workflow.manage`, `sla.extend`
- حضور: `attendance.self/view`
- خاص: `transfer.identity.view`, `complaints.manage`, `gallery.manage/approve`, `media.upload`, `seo.manage`, `design.manage`, `audit.view`

### ۳.۳ دامنه‌های دید (Scopes)

```typescript
type Scope = 'GLOBAL' | 'BRANCH' | 'DEPARTMENT' | 'NONE'
```

- **GLOBAL**: فقط SUPER_ADMIN — همه شعب
- **BRANCH**: CONSULAR_ADMIN و FINANCE (با consulateId) — یک شعبه
- **DEPARTMENT**: DEPT_MANAGER, OFFICER, نقش‌های تخصصی — یک بخش در یک شعبه
- **NONE**: IT_ADMIN, SUPPORT_OFFICER, CITIZEN — بدون دسترسی به پرونده

⚠️ **نکته امنیتی:** `actor()` در `lib/guard.ts` برای موبایل `channel==='mobile'` را رد می‌کند — مسیرهای موبایل باید guard جداگانه داشته باشند.

## ۴. کاتالوگ خدمات موجود

۱۵ خدمت در seed تعریف شده است (جزئیات در گزارش جداگانه `ACMS-CONSULAR-SERVICE-CATALOGUE-FA.md`):

1. **PASSPORT** — پاسپورت
2. **TAZKIRA** — تذکره
3. **ATTESTATION** — تصدیق اسناد
4. **POWER_OF_ATTORNEY** — وکالت‌نامه
5. **BIRTH** — گواهی تولد
6. **MARRIAGE** — سند ازدواج
7. **VISA** — ویزا
8. **STUDENT** — امور دانشجویی
9. **IDENTITY_VERIFY** — تثبیت هویت
10. **IDENTITY_VERIFY_SPECIAL** — تثبیت هویت ویژه
11. **TAZKIRA_ABSENTEE** — تذکره غیابی
12. **STUDENT_TRAVEL_DOC** — سند رفت‌وبرگشت دانشجویی
13. **BANK_ACCOUNT** — افتتاح حساب بانکی
14. **MONEY_TRANSFER** — انتقال پول و صرافی
15. **OTHER** — سایر خدمات

هر خدمت دارای:
- `formSchema` (JSON) — فیلدهای فرم
- `requirements` — مدارک مورد نیاز (متن)
- `departmentId` — بخش مسئول
- `fee`, `estimatedDays`, `active`, `audience`

## ۵. قابلیت‌های چندسازمانی فعلی

### ۵.۱ نقاط قوت ✅

1. **مدل Consulate با سلسله‌مراتب** — parent/children، type (EMBASSY/CONSULATE/REPRESENTATION)
2. **ConsulateService** — فعال/غیرفعال کردن خدمت per consulate، ظرفیت روزانه، مدت نوبت
3. **ConsulateJurisdiction** — حوزه جغرافیایی هر مرکز (کشور/منطقه/اولویت)
4. **User.consulateId** — وابستگی کاربر به یک سازمان
5. **ConsularRequest.consulateId** — درخواست متعلق به یک سازمان
6. **Tariff.consulateId** — تعرفه per consulate (اختیاری)
7. **AppointmentSlot.consulateId** — نوبت‌دهی per consulate
8. **roleScope()** — محاسبه دامنه دید بر اساس نقش + consulateId
9. **branchFilter()** — فیلتر امن برای گزارش‌ها (هرگز 'all' برای نقش غیرمجاز)

### ۵.۲ کمبودها ❌

1. **Department مستقل از Consulate** — بخش‌ها سراسری هستند، نه per-organization
2. **عدم وجود مدل ServiceManagerAssignment** — رابطه many-to-many بین مدیر و خدمت وجود ندارد
3. **User فقط یک consulateId** — امکان عضویت در چند سازمان وجود ندارد
4. **عدم وجود OrganizationMembership** — مدل جداگانه برای عضویت کاربر در سازمان نیست
5. **Service.departmentId تکی** — خدمت فقط یک بخش دارد، چندبخشی نیست
6. **عدم وجود ServiceConfiguration per consulate** — تنظیمات خدمت per consulate محدود به active/capacity است
7. **عدم وجود Department در Consulate** — هر کنسولگری نمی‌تواند بخش‌های متفاوتی داشته باشد

## ۶. ریسک‌های امنیتی

### ۶.۱ IDOR و جداسازی سازمانی

| ریسک | شدت | توضیح |
|------|-----|-------|
| دسترسی بین کنسولگری‌ها | 🔴 بالا | باید در هر API route بررسی شود؛ frontend hiding کافی نیست |
| دسترسی مالی به PII | 🔴 بالا | FINANCE نباید portrait/identity docs/video ببیند |
| دسترسی خدمت بدون تخصیص | 🟡 متوسط | manager خدمت A نباید به خدمت B دسترسی داشته باشد |
| ارتقای نقش | 🔴 بالا | CONSULAR_ADMIN نباید CONSULAR_ADMIN جدید بسازد |
| تغییر سازمان بدون audit | 🟡 متوسط | `consulateId` تغییر باید audited شود |

### ۶.۲ نقاط نیازمند بررسی

1. **lib/access.ts** — `accessibleRequest` / `requestScope` باید organization + service را چک کند
2. **lib/guard.ts** — `actor()` موبایل را رد می‌کند؛ مسیرهای موبایل نیازمند guard جداگانه‌اند
3. **lib/service-docs-core.ts** — `categoryVisibleTo` برای FINANCE محدودیت دارد ✅
4. **API routes** — هر route باید `consulateId` را از session بگیرد، نه از client

## ۷. وضعیت تست‌ها

### ۷.۱ تست‌های موجود

- **وب:** ۱۰۰+ فایل تست در `tests/` — شامل rbac, security, workflow, face-review, mobile-auth
- **اندروید:** ۲۰۲ تست — ۱۹۸ پاس، ۴ fail (در فاز ۲.۵ اصلاح شد)

### ۷.۲ تست‌های لازم (پیشنهاد)

1. جداسازی سازمانی: admin زاهدان ≠ داده‌های مشهد
2. جداسازی خدمتی: manager خدمت A ≠ خدمت B
3. many-to-many: manager با ۲ خدمت، هر دو در دسترس
4. حذف manager: سایر مدیران باقی می‌مانند
5. finance isolation: عدم دسترسی به اسناد هویتی
6. workflow bypass: عدم امکان رد شدن مرحله با API مستقیم

## ۸. زیرساخت و VPS

**مشخصات برنامه‌ریزی‌شده:**
- ۸GB RAM, ۸ CPU, ۸۰GB disk, تهران دیتاسنتر

**الزامات معماری:**
- پردازش OCR/video نباید sync در request handler باشد
- نیاز به job queue + concurrency limits
- PostgreSQL + encrypted file storage + backups
- اندازه‌گیری واقعی مصرف منابع قبل از ادعای performance

⚠️ **ادعای production readiness نمی‌شود** تا زمانی که load test و resource measurement انجام شود.

## ۹. طبقه‌بندی وضعیت

| حوزه | وضعیت |
|------|-------|
| مدل Consulate سلسله‌مراتبی | IMPLEMENTED AND VERIFIED |
| ConsulateService (فعال‌سازی per consulate) | IMPLEMENTED AND VERIFIED |
| RBAC با scope سازمانی | IMPLEMENTED AND VERIFIED |
| جداسازی finance از PII | IMPLEMENTED BUT NOT VERIFIED (نیازمند تست جامع) |
| Department per organization | NOT IMPLEMENTED |
| ServiceManagerAssignment (M2M) | NOT IMPLEMENTED |
| OrganizationMembership | NOT IMPLEMENTED |
| ServiceConfiguration per consulate | PARTIALLY IMPLEMENTED |
| OCR pipeline (Tesseract/PaddleOCR) | PARTIALLY IMPLEMENTED — نیازمند بررسی DLL/poppler |
| Government identity verification | BLOCKED BY EXTERNAL SERVICE — provider مجاز پیکربندی نشده |

## ۱۰. توصیه‌های فاز بعد

1. **فاز ۲:** طراحی مدل‌های `OrganizationMembership`, `ServiceManagerAssignment`, `Department` (با consulateId)، `ServiceConfiguration`
2. **فاز ۳:** پیاده‌سازی backend isolation + authorization در API layer
3. **فاز ۴:** داشبوردهای وب (central/org/service/finance/specialist)
4. **فاز ۵:** یکپارچه‌سازی اندروید با قراردادهای جدید
5. **فاز ۶:** تست‌های جامع جداسازی + build verification

---
*این گزارش بر اساس حسابرسی فقط-خواندنی تهیه شده است. هیچ کدی تغییر نکرده و هیچ دیتابیسی دست‌کاری نشده است.*
