# ماتریس نقش‌ها و مجوزهای ACMS

**تاریخ:** ۱۴۰۵/۰۹/۱۱  
**نسخه:** ۱.۰  
**مبنای استخراج:** `lib/rbac-core.ts`, `lib/guard.ts`, `lib/access.ts`, `prisma/schema.prisma`

## ۱. نقش‌های موجود (۱۳ نقش)

| نقش | دامنه دید (Scope) | توضیح | consulateId الزامی؟ |
|-----|------------------|-------|---------------------|
| `SUPER_ADMIN` | GLOBAL | مدیر کل سیستم — همه شعب، همه مجوزها | ❌ (سراسری) |
| `IT_ADMIN` | NONE | مدیر فناوری اطلاعات — فنی، بدون دسترسی به پرونده/مالی | ❌ |
| `CONSULAR_ADMIN` | BRANCH | مدیر کنسولگری — سازمان اختصاص‌یافته | ✅ الزامی |
| `DEPT_MANAGER` | DEPARTMENT | مدیر بخش — یک بخش در یک شعبه | ✅ + departmentId |
| `OFFICER` | DEPARTMENT | کارمند عمومی — یک بخش در یک شعبه | ✅ + departmentId |
| `PASSPORT_OFFICER` | DEPARTMENT | متخصص پاسپورت (بخش PASSPORT) | ✅ + departmentId=PASSPORT |
| `MEDIA_OFFICER` | DEPARTMENT | متخصص تصاویر و ویدئو (MEDIA) | ✅ + departmentId=MEDIA |
| `MARRIAGE_OFFICER` | DEPARTMENT | متخصص ازدواج (MARRIAGE) | ✅ + departmentId=MARRIAGE |
| `STUDENT_OFFICER` | DEPARTMENT | متخصص دانشجویی (STUDENT) | ✅ + departmentId=STUDENT |
| `DOCUMENTS_OFFICER` | DEPARTMENT | متخصص اسناد (ATTESTATION) | ✅ + departmentId=ATTESTATION |
| `FINANCE` | BRANCH یا NONE | مسئول مالی — اگر consulateId نداشته باشد: NONE | ⚠️ اختیاری |
| `SUPPORT_OFFICER` | NONE | پشتیبانی — فقط complaints | ❌ |
| `CITIZEN` | NONE | شهروند | — |

## ۲. ماتریس مجوزها (۳۱ مجوز)

| مجوز | SUPER_ADMIN | IT_ADMIN | CONSULAR_ADMIN | DEPT_MANAGER | OFFICER (تخصصی) | FINANCE | SUPPORT |
|------|-------------|----------|----------------|--------------|-----------------|---------|---------|
| `rate.view` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| `rate.manage` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `tariff.view` | ✅ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ |
| `tariff.manage` | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `tariff.discount` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `invoice.view` | ✅ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ |
| `invoice.issue` | ✅ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ |
| `finance.view` | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | ❌ |
| `finance.approve` | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | ❌ |
| `case.review` | ✅ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ |
| `case.approve` | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `case.assign` | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `sla.extend` | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `export.data` | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `report.view` | ✅ | ❌ | ✅ | ✅ | ❌ | ✅ | ❌ |
| `users.manage` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `staff.manage` | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `branch.manage` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `branch.view` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `audit.view` | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `security.manage` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `it.manage` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `it.logs` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `it.users` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `ticket.manage` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `messenger.manage` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `workflow.manage` | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `attendance.view` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `attendance.self` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `complaints.manage` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| `transfer.identity.view` | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `gallery.manage` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `gallery.approve` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `media.upload` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `seo.manage` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `design.manage` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

**نکته:** `SUPER_ADMIN` همه مجوزها را دارد (`[...PERMISSIONS]`).  
**مجوزهای اختصاصی SUPER_ADMIN** (`SUPER_ONLY_PERMS`): `users.manage`, `branch.manage`, `security.manage`, `it.manage`, `rate.manage`, `design.manage`, `seo.manage`

## ۳. قواعد تخصیص نقش (validateAssignment)

| نقش | consulateId | departmentId | قاعده |
|-----|-------------|--------------|-------|
| IT_ADMIN | ❌ نباید داشته باشد | — | «مدیر فناوری اطلاعات به شعبه وابسته نیست» |
| FINANCE | ⚠️ اختیاری | — | بدون شعبه = سراسری (scope NONE) |
| SUPPORT_OFFICER | ⚠️ اختیاری | — | بدون شعبه مجاز |
| نقش تخصصی (PASSPORT_OFFICER و…) | ✅ الزامی | ✅ فقط بخش خودش | SECTION_ROLE_DEPT enforce می‌شود |
| DEPT_MANAGER / OFFICER | ✅ الزامی | ✅ الزامی | بدون بخش = خطا |

## ۴. قواعد مدیریت کاربر (canManageTarget)

- هیچ‌کس نمی‌تواند روی خودش عمل کند (`actor.id === target.id` → false)
- هیچ‌کس نمی‌تواند روی SUPER_ADMIN عمل کند (حتی SUPER_ADMIN دیگر روی خودش؟ خیر — target.role SUPER_ADMIN → false)
- SUPER_ADMIN روی همه (غیر از خودش و SUPER_ADMINها) مجاز است
- IT_ADMIN فقط `unlock` (باز کردن قفل) برای هر غیر-SUPER_ADMIN
- CONSULAR_ADMIN فقط روی کارکنان شعبه خودش و فقط نقش‌های قابل‌تخصیص (`BRANCH_ASSIGNABLE`)

**`BRANCH_ASSIGNABLE`** (نقش‌هایی که CONSULAR_ADMIN می‌تواند بسازد):
DEPT_MANAGER, OFFICER, PASSPORT/MEDIA/MARRIAGE/STUDENT/DOCUMENTS_OFFICER, FINANCE, SUPPORT_OFFICER  
❌ هرگز CONSULAR_ADMIN / IT_ADMIN / SUPER_ADMIN نمی‌سازد.

## ۵. کمبودهای معماری چندسازمانی

### ۵.۱ نقش‌های پیشنهادی جدید (برای فاز ۲)

| نقش پیشنهادی | وضعیت فعلی | اقدام |
|--------------|-----------|-------|
| Organization Administrator | ≈ CONSULAR_ADMIN | ارتقا: مدیریت per-organization کامل |
| Deputy Administrator | ❌ وجود ندارد | نقش جدید با مجوزهای محدودتر |
| Service Manager | ≈ DEPT_MANAGER (تکی) | نیازمند M2M assignment |
| Service Officer | ≈ OFFICER تخصصی | نیازمند service assignment |
| Application Reviewer | ≈ case.review | قابل پیکربندی per service |
| Document Reviewer | ≈ case.review | قابل پیکربندی per service |
| Finance Officer | ≈ FINANCE | ✅ موجود |
| Finance Manager | ❌ تفکیک ندارد | تفکیک view/approve |
| Appointment Officer | ❌ نقش مستقل ندارد | مجوز appointment.* جدید |
| Senior Approver | ≈ DEPT_MANAGER | نیازمند تعریف |
| Auditor | ❌ نقش مستقل ندارد | فقط audit.view + report.view (read-only) |
| Read-only Officer | ❌ وجود ندارد | نقش جدید read-only |

### ۵.۲ مدل مفقود: ServiceManagerAssignment

رابطه فعلی: `Service.departmentId` (تکی) + `User.departmentId` (تکی)

**مدل لازم (many-to-many):**
```prisma
model ServiceManagerAssignment {
  id           String   @id @default(cuid())
  consulateId  String
  serviceId    String
  userId       String
  status       String   @default("ACTIVE") // ACTIVE | INACTIVE | EXPIRED
  role         String   @default("MANAGER") // MANAGER | OFFICER | REVIEWER
  assignedAt   DateTime @default(now())
  assignedById String
  validFrom    DateTime?
  validUntil   DateTime?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  consulate    Consulate @relation(...)
  service      Service   @relation(...)
  user         User      @relation(...)
  @@unique([consulateId, serviceId, userId])
  @@index([userId, status])
  @@index([serviceId, consulateId, status])
}
```

**اصل کلیدی:** دسترسی manager از ترکیب (organization membership × service assignments × permissions) محاسبه می‌شود، نه از یک `managerId` روی service.

## ۶. مجوزهای پیشنهادی جدید

| مجوز جدید | هدف |
|-----------|-----|
| `org.manage` | مدیریت سازمان (فقط مرکزی) |
| `org.users.manage` | مدیریت کاربران سازمان (مدیر سازمان) |
| `service.assign` | تخصیص manager به خدمت |
| `service.config.manage` | پیکربندی خدمت per organization |
| `department.manage` | مدیریت بخش‌های سازمان |
| `appointment.manage` | مدیریت نوبت‌ها |
| `document.view.identity` | مشاهده اسناد هویتی (فقط specialist) |
| `document.view.finance` | مشاهده اسناد مالی (فقط finance) |
| `video.view` | مشاهده ویدئوی اظهار اراده |
| `audit.org.view` | مشاهده audit سازمان خود |

⚠️ **اصل:** FINANCE هرگز `document.view.identity` یا `video.view` نمی‌گیرد — در backend enforce می‌شود، نه فقط UI.

## ۷. طبقه‌بندی

| حوزه | وضعیت |
|------|-------|
| RBAC نقش‌محور با scope | IMPLEMENTED AND VERIFIED |
| مجوزهای سفارشی per-user (custom string) | IMPLEMENTED AND VERIFIED |
| جدا‌سازی FINANCE از PII | IMPLEMENTED BUT NOT VERIFIED |
| IT_ADMIN بدون اختیار اداری | IMPLEMENTED AND VERIFIED |
| ServiceManagerAssignment (M2M) | NOT IMPLEMENTED |
| Deputy/Auditor/Read-only roles | NOT IMPLEMENTED |
| مجوزهای service-level per organization | NOT IMPLEMENTED |

---
*هیچ مجوزی بر اساس حدس اضافه نشده است؛ مجوزهای جدید پیشنهادی نیازمند تأیید در فاز ۲ هستند.*
