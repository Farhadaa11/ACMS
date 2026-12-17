# معماری چندسازمانی (Multi-Tenant) ACMS

**تاریخ:** ۱۴۰۵/۰۹/۱۱  
**نسخه:** ۱.۰ — طرح پیشنهادی فاز ۲  
**اصل:** عدم بازنویسی بی‌جهت؛ توسعه تدریجی روی معماری موجود

## ۱. اصول طراحی

1. **یک بک‌اند برای وب و اندروید** — هیچ بک‌اند جداگانه موبایل ساخته نمی‌شود
2. **Deny-by-default** — بدون مجوز صریح، دسترسی رد می‌شود
3. **Backend-enforced isolation** — جداسازی سازمانی در API/DB layer، نه فقط UI
4. **PostgreSQL باقی می‌ماند** — `provider = "postgresql"` در schema اصلی تغییر نمی‌کند
5. **قابل توسعه** — افزودن کنسولگری جدید بدون تغییر کد (فقط رکورد در Consulate)
6. **Audit همه‌جا** — تغییرات سازمان/نقش/تخصیص/پرداخت/تصمیم audited می‌شوند

## ۲. مدل سازمانی پیشنهادی

### ۲.۱ سازمان = Consulate (موجود، با توسعه)

مدل `Consulate` فعلی مناسب است و توسعه می‌یابد:

```prisma
model Consulate {
  id              String   @id @default(cuid())
  name            String   @unique
  code            String?  @unique  // THR, MHD, ZAH, ...
  type            String   @default("CONSULATE") // EMBASSY | CONSULATE | REPRESENTATION
  parentId        String?  // سلسله‌مراتب (موجود)
  // ... فیلدهای فعلی ...
  // جدید در فاز ۲:
  departments     Department[]       // بخش‌های این سازمان
  memberships     OrganizationMembership[]
  serviceConfigs  ServiceConfiguration[]
  managerAssigns  ServiceManagerAssignment[]
}
```

### ۲.۲ عضویت در سازمان (مدل جدید)

مشکل فعلی: `User.consulateId` فقط یک سازمان را نشان می‌دهد. کاربر مرکزی (SUPER_ADMIN) یا کارمند چندسازمانی نیازمند مدل جداگانه است.

```prisma
model OrganizationMembership {
  id            String    @id @default(cuid())
  userId        String
  consulateId   String
  role          String    // ORG_ADMIN | DEPUTY | MANAGER | OFFICER | FINANCE | AUDITOR | READONLY
  status        String    @default("ACTIVE") // ACTIVE | SUSPENDED | REVOKED
  joinedAt      DateTime  @default(now())
  joinedById    String?   // چه کسی عضو کرد
  validUntil    DateTime?
  user          User      @relation(...)
  consulate     Consulate @relation(...)
  @@unique([userId, consulateId])
  @@index([consulateId, status])
}
```

**قاعده دسترسی:** `effectiveConsulates(user)` = 
- SUPER_ADMIN → همه سازمان‌ها (با audit)
- غیر آن → فقط سازمان‌هایی که membership فعال دارند
- کاربر بدون membership فعال → هیچ دسترسی سازمانی

### ۲.۳ بخش‌ها per سازمان (توسعه Department)

```prisma
model Department {
  id            String     @id @default(cuid())
  code          String     // PASSPORT, MEDIA, ... (per سازمان یکتا)
  title         String
  consulateId   String?    // 🆕 nullable برای سازگاری با داده قدیمی؛ در عمل الزامی
  consulate     Consulate? @relation(...)
  @@unique([consulateId, code])
}
```

مهاجرت: بخش‌های سراسری فعلی (بدون consulateId) به همه سازمان‌ها کپی یا به‌صورت template نگه داشته می‌شوند.

### ۲.۴ تخصیص مدیر خدمت — Many-to-Many (مدل کلیدی جدید)

```prisma
model ServiceManagerAssignment {
  id            String    @id @default(cuid())
  consulateId   String
  serviceId     String
  userId        String
  status        String    @default("ACTIVE")
  role          String    @default("MANAGER") // MANAGER | OFFICER | REVIEWER | FINANCE_VIEW
  assignedAt    DateTime  @default(now())
  assignedById  String
  validFrom     DateTime?
  validUntil    DateTime?
  consulate     Consulate @relation(...)
  service       Service   @relation(...)
  user          User      @relation(...)
  @@unique([consulateId, serviceId, userId])
  @@index([userId, status])
  @@index([serviceId, consulateId, status])
}
```

**محاسبه دسترسی manager:**
```
canAccessService(user, consulateId, serviceId) =
  isCentralAdmin(user)  // با audit
  OR (hasActiveMembership(user, consulateId)
      AND hasActiveAssignment(user, consulateId, serviceId)
      AND hasPermission(user, requiredPerm))
```

### ۲.۵ پیکربندی خدمت per سازمان (مدل جدید)

```prisma
model ServiceConfiguration {
  id                String    @id @default(cuid())
  consulateId       String
  serviceId         String
  active            Boolean   @default(true)
  // مدارک (JSON: [{code, required, condition}])
  requiredDocs      String    @default("[]")
  optionalDocs      String    @default("[]")
  // فرم (JSON schema) — null = استفاده از فرم سراسری Service
  formSchema        String?
  // نوبت و ویدئو
  appointmentRequired Boolean @default(false)
  videoDeclarationRequired Boolean @default(false)
  // تعرفه خاص سازمان — null = Tariff سراسری
  tariffId          String?
  workflowId        String?   // گردش‌کار خاص سازمان
  consulate         Consulate @relation(...)
  service           Service   @relation(...)
  @@unique([consulateId, serviceId])
}
```

`ConsulateService` فعلی در این مدل ادغام می‌شود (active/capacity/duration به اینجا منتقل می‌شوند) یا به‌عنوان لایه دسترسی باقی می‌ماند — تصمیم در فاز ۲ با migration امن.

## ۳. استراتژی مجوزدهی (Permission Matrix)

### ۳.۱ سلسله‌مراتب مدیریتی

```
Central (SUPER_ADMIN / Central Auditor)
├── سازمان A (ORG_ADMIN)
│   ├── بخش‌ها (Departments)
│   │   ├── خدمت ۱ (Managers: M2M)
│   │   └── خدمت ۲ (Managers: M2M)
│   └── Finance (invoice-only, بدون PII)
├── سازمان B (ORG_ADMIN)
│   └── ...
└── سازمان C (Embassy)
    └── ...
```

### ۳.۲ قواعد کلیدی

| قاعده | پیاده‌سازی |
|-------|-----------|
| ORG_ADMIN فقط سازمان خودش | `membership.consulateId === actor.consulateId` در هر API |
| Manager فقط خدمت تخصیص‌یافته | `ServiceManagerAssignment` فعال الزامی |
| FINANCE بدون PII | `categoryVisibleTo` + عدم دسترسی به media/video/document identity |
| Central صریح و audited | SUPER_ADMIN با `audit.view` + ثبت دسترسی بین‌سازمانی |
| Deny-by-default | بدون assignment/membership → 403 |

## ۴. گردش‌کار مالی → متخصص (Routing)

```
Application ──[invoice issued]──> FINANCE queue (فقط مبالغ/مرجع پرداخت)
     │
     └──[payment verified]──> Service Department queue
              │
              ├── specialist (مجاز per assignment) ──> dossier کامل + OCR + video
              ├── return-for-correction ──> نسخه‌های اصلی حفظ می‌شوند
              └── reject (فقط اگر workflow اجازه دهد)
```

- callback پرداخت بدون inquiry موفق هرگز «پرداخت موفق» نیست ✅ (موجود)
- پس از تأیید پرداخت، case به صف خدمت صحیح (org + service) می‌رود
- Finance هرگز portrait/identity/biometric/video نمی‌بیند

## ۵. سند و OCR

```
Upload ──> validate (type/size) ──> classify ──> quality check
       ──> OCR extract ──> confidence ──> citizen confirm ──> human review (uncertain)
```

- Classification ≠ OCR — هر دو جدا
- OCR به تنهایی اصالت را ثابت نمی‌کند
- عدم قطعیت → human review (هرگز auto-reject کور)
- داده استخراج‌شده تا تأیید شهروند «تأییدنشده» است ✅ (موجود: extractedData + reviewStatus)

**وضعیت فعلی:** Tesseract/PaddleOCR در `lib/identity/` — نیازمند بررسی DLL (`libpaddle.pyd`) و poppler-utils روی Windows. Job queue برای VPS لازم است.

## ۶. ویدئوی اظهار اراده

- ۱۰–۲۰ ثانیه، مرتبط با application، فقط برای reviewer مجاز
- ذخیره امن + retention + audit
- **به‌تنهایی اثبات هویت/liveness نیست** — فقط سند اظهار اراده

مدل فعلی `VoiceCheck`/`VerificationSession` زیرساخت خوبی است؛ نیازمند: `videoRequired` در ServiceConfiguration + دسترسی specialist-only.

## ۷. داشبوردها (فاز ۴)

| داشبورد | مخاطب | داده |
|---------|-------|------|
| Central | SUPER_ADMIN/Central Auditor | همه سازمان‌های مجاز، آمار تجمیعی |
| Organization | ORG_ADMIN | پرونده‌ها/کارکنان/مالی/نوبت‌های سازمان خودش |
| Service Manager | M2M assignees | فقط خدمات تخصیص‌یافته |
| Finance | FINANCE | فقط invoice/payment — بدون PII |
| Specialist | مجاز per assignment | پرونده کامل + OCR + correction |

## ۸. استراتژی مهاجرت (بدون از دست دادن داده)

1. مدل‌های جدید additive اضافه می‌شوند (بدون حذف فیلدهای قدیمی)
2. Backfill: `User.consulateId` → `OrganizationMembership` رکورد ایجاد می‌کند
3. `Service.departmentId` → assignment اولیه برای DEPT_MANAGERها
4. Dual-read در دوره گذار، سپس حذف تدریجی فیلدهای منسوخ
5. **هیچ migration روی production بدون مجوز صریح اجرا نمی‌شود**

## ۹. زیرساخت VPS (۸GB/۸CPU/۸۰GB)

- Next.js + PostgreSQL + encrypted storage
- **Job queue جدا برای OCR/video** — هرگز sync در request handler
- Concurrency limits + resource measurement قبل از هر ادعای performance
- Backup رمزنگاری‌شده + monitoring
- ⚠️ **Production readiness ادعا نمی‌شود** تا load test انجام شود

## ۱۰. طبقه‌بندی

| جزء | وضعیت |
|-----|-------|
| مدل Consulate سلسله‌مراتبی | IMPLEMENTED AND VERIFIED |
| OrganizationMembership | NOT IMPLEMENTED (طراحی آماده) |
| ServiceManagerAssignment M2M | NOT IMPLEMENTED (طراحی آماده) |
| ServiceConfiguration | PARTIALLY IMPLEMENTED (ConsulateService پایه) |
| Department per organization | NOT IMPLEMENTED (طراحی آماده) |
| Job queue برای OCR | NOT IMPLEMENTED |
| Government verification provider | BLOCKED BY EXTERNAL SERVICE |

---
*این سند طرح فاز ۲ است — برای پیاده‌سازی نیازمند تأیید است و هیچ کد production دست‌کاری نشده است.*
