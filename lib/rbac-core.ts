// هستهٔ خالص (بدون وابستگی به دیتابیس) کنترل دسترسی: نقش‌ها، مجوزها، دامنهٔ دید و قواعد مدیریت کاربران.
// همهٔ تصمیم‌های امنیتی در سرور از همین توابع می‌گذرند و بدون Prisma قابل آزمون‌اند.

export const PERMISSIONS = [
  // ---- موجود (Enterprise 2.0) ----
  'rate.view', 'rate.manage', 'tariff.view', 'tariff.manage', 'tariff.discount',
  'invoice.view', 'invoice.issue', 'design.manage', 'seo.manage',
  'gallery.manage', 'gallery.approve', 'media.upload',
  'users.manage',      // تعیین نقش و مجوز اختصاصی (فقط SUPER_ADMIN در سرور تضمین می‌شود)
  'audit.view', 'security.manage', // security.manage = پشتیبان‌گیری/بازیابی
  // ---- فاز ۱: سازمان، شعب، گردش‌کار، فنی ----
  'branch.manage',     // ایجاد/ویرایش/غیرفعال‌سازی شعب و نمایندگی‌ها
  'branch.view',       // مشاهدهٔ شعبهٔ خود (یا همهٔ شعب برای مدیر کل)
  'staff.manage',      // ایجاد/غیرفعال‌سازی کارکنان در دامنهٔ خود
  'report.view',       // آمار و گزارش‌ها در دامنهٔ خود
  'export.data',       // خروجی دادهٔ پرونده‌ها در دامنهٔ خود
  'case.review',       // بررسی پرونده/مدرک و تغییر وضعیت‌های غیرنهایی
  'case.approve',      // تأیید نهایی اداری (MANAGER_APPROVED/COMPLETED/READY_FOR_PICKUP)
  'finance.view', 'finance.approve', 'transfer.identity.view',
  'complaints.manage',
  'it.manage',         // مدیریت فنی سامانه (بدون هیچ اختیار اداری روی پرونده‌ها)
  'it.logs',           // مشاهدهٔ گزارش فنی (بدون رویدادهای محتوای پرونده)
  'it.users',          // رفع مشکل ورود (باز کردن قفل حساب)؛ بدون تغییر نقش یا رمز
  'ticket.manage',     // مدیریت تیکت‌های IT (فاز ۶)
  'messenger.manage',  // مدیریت ربات پیام‌رسان (روبیکا): فعال‌سازی، قالب‌ها، تاریخچه، ارسال مجدد
  'attendance.self',   // ثبت ورود/خروج و دیدن حضور خود (همهٔ کارکنان)
  'attendance.view',   // دیدن حضور و غیاب دیگران در دامنهٔ خود (IT: همه؛ مدیر شعبه: مرکز خود)
  'workflow.manage',   // تعریف/انتشار Workflow و شروع آن برای پرونده (Stage 30)
  'case.assign',       // تخصیص/تغییر مسئول پرونده در دامنهٔ خود (Stage 31)
  'sla.extend',        // تمدید مهلت SLA مرحله با دلیل (Stage 32)
] as const;
export type Perm = typeof PERMISSIONS[number];

export const ROLES = [
  'SUPER_ADMIN', 'IT_ADMIN', 'CONSULAR_ADMIN', 'DEPT_MANAGER', 'OFFICER',
  'PASSPORT_OFFICER', 'MEDIA_OFFICER', 'MARRIAGE_OFFICER', 'STUDENT_OFFICER', 'DOCUMENTS_OFFICER',
  'FINANCE', 'SUPPORT_OFFICER', 'CITIZEN',
] as const;
export type Role = typeof ROLES[number];

/** نقش‌های تخصصی بخش ← کد بخش (Department.code) که فقط به آن دسترسی دارند. */
export const SECTION_ROLE_DEPT: Record<string, string> = {
  PASSPORT_OFFICER: 'PASSPORT',
  MEDIA_OFFICER: 'MEDIA',
  MARRIAGE_OFFICER: 'MARRIAGE',
  STUDENT_OFFICER: 'STUDENT',
  DOCUMENTS_OFFICER: 'ATTESTATION', // «اسناد و مدارک» = بخش تصدیق اسناد در دادهٔ فعلی
};
export const isSectionRole = (r: string) => r in SECTION_ROLE_DEPT;

const CASE_STAFF: Perm[] = ['tariff.view', 'invoice.view', 'invoice.issue', 'case.review'];

export const ROLE_DEFAULTS: Record<string, Perm[]> = {
  SUPER_ADMIN: [...PERMISSIONS],
  // فنی: بالاترین اختیار فنی، صفر اختیار اداری (case.*، invoice.*، finance.* ندارد).
  IT_ADMIN: ['rate.view', 'branch.view', 'it.manage', 'it.logs', 'it.users', 'ticket.manage', 'security.manage', 'messenger.manage', 'attendance.view'],
  CONSULAR_ADMIN: [
    'rate.view', 'tariff.view', 'tariff.manage', 'invoice.view', 'invoice.issue', 'audit.view',
    'branch.view', 'staff.manage', 'report.view', 'export.data', 'case.review', 'case.approve',
    'finance.view', 'finance.approve', 'transfer.identity.view', 'attendance.view',
    'workflow.manage', 'case.assign', 'sla.extend',
  ],
  DEPT_MANAGER: ['rate.view', 'tariff.view', 'invoice.view', 'invoice.issue', 'case.review', 'case.approve', 'report.view', 'case.assign', 'sla.extend'],
  OFFICER: [...CASE_STAFF],
  PASSPORT_OFFICER: [...CASE_STAFF],
  MEDIA_OFFICER: [...CASE_STAFF],
  MARRIAGE_OFFICER: [...CASE_STAFF],
  STUDENT_OFFICER: [...CASE_STAFF],
  DOCUMENTS_OFFICER: [...CASE_STAFF],
  // مشاهدهٔ شمارهٔ مدرک انتقال مجوزی حساس و مستقل است؛ به نقش مالی به‌صورت پیش‌فرض داده نمی‌شود.
  FINANCE: ['rate.view', 'tariff.view', 'invoice.view', 'invoice.issue', 'finance.view', 'finance.approve', 'report.view'],
  SUPPORT_OFFICER: ['complaints.manage'],
  CITIZEN: [],
};

// همهٔ کارکنان (نه شهروند) حضور خود را ثبت می‌کنند.
for (const r of Object.keys(ROLE_DEFAULTS)) if (r !== 'CITIZEN' && r !== 'SUPER_ADMIN') ROLE_DEFAULTS[r].push('attendance.self');

export function effectivePermissions(role: string, custom: string | null | undefined): Perm[] {
  if (role === 'SUPER_ADMIN') return [...PERMISSIONS];
  const set = new Set<string>(ROLE_DEFAULTS[role] ?? []);
  for (const t of (custom || '').split(',').map(x => x.trim()).filter(Boolean)) {
    if (t.startsWith('-')) set.delete(t.slice(1));
    else if ((PERMISSIONS as readonly string[]).includes(t)) set.add(t);
  }
  return [...set] as Perm[];
}
export const hasPermission = (role: string, custom: string | null | undefined, p: Perm) =>
  effectivePermissions(role, custom).includes(p);

// ======================= دامنهٔ دید =======================
export type Scope = 'GLOBAL' | 'BRANCH' | 'DEPARTMENT' | 'NONE';

/**
 * دامنهٔ دیدِ دادهٔ پرونده‌ها برای هر نقش.
 * - GLOBAL: همهٔ شعب (فقط SUPER_ADMIN)
 * - BRANCH: همهٔ بخش‌های یک شعبه (CONSULAR_ADMIN و FINANCE با consulateId معتبر)
 * - DEPARTMENT: یک بخش در یک شعبه (نیازمند هر دو؛ نبودِ هرکدام = بدون دسترسی)
 * - NONE: هیچ پروندهٔ کنسولی‌ای (IT، پشتیبانی، شهروند، و Finanz بدون consulateId)
 */
export function roleScope(role: string, consulateId: string | null | undefined): Scope {
  if (role === 'SUPER_ADMIN') return 'GLOBAL';
  if (role === 'CONSULAR_ADMIN') return 'BRANCH';
  if (role === 'FINANCE') return consulateId ? 'BRANCH' : 'NONE';
  if (role === 'DEPT_MANAGER' || role === 'OFFICER' || isSectionRole(role)) return 'DEPARTMENT';
  return 'NONE';
}

export type BranchFilter = { kind: 'all' } | { kind: 'branch'; consulateId: string } | { kind: 'none' };
/** فیلتر شعبه برای گزارش‌ها/پرداخت‌ها/کاربران؛ هرگز «همه» را برای نقش غیرمجاز برنمی‌گرداند. */
export function branchFilter(role: string, consulateId: string | null | undefined): BranchFilter {
  const s = roleScope(role, consulateId);
  if (s === 'GLOBAL') return { kind: 'all' };
  if (!consulateId) return { kind: 'none' };
  if (s === 'BRANCH' || s === 'DEPARTMENT') return { kind: 'branch', consulateId };
  return { kind: 'none' };
}

// ======================= مدیریت کاربران =======================
export const STAFF_ROLES = ROLES.filter(r => r !== 'SUPER_ADMIN' && r !== 'CITIZEN') as readonly string[];
const BRANCH_ASSIGNABLE = ['DEPT_MANAGER', 'OFFICER', 'PASSPORT_OFFICER', 'MEDIA_OFFICER', 'MARRIAGE_OFFICER',
  'STUDENT_OFFICER', 'DOCUMENTS_OFFICER', 'FINANCE', 'SUPPORT_OFFICER'];

/** نقش‌هایی که این نقش می‌تواند برای کارمند جدید تعیین کند. مدیر شعبه هرگز CONSULAR_ADMIN/IT_ADMIN/SUPER_ADMIN نمی‌سازد. */
export function assignableRoles(actorRole: string): string[] {
  if (actorRole === 'SUPER_ADMIN') return [...STAFF_ROLES];
  if (actorRole === 'CONSULAR_ADMIN') return [...BRANCH_ASSIGNABLE];
  return [];
}

type U = { id: string; role: string; consulateId?: string | null };
/**
 * آیا بازیگر مجاز است روی کاربر هدف عمل کند؟
 *  - 'staff'  : فعال/غیرفعال‌سازی و بازنشانی رمز
 *  - 'unlock' : رفع قفل ورود (IT_ADMIN برای هر حساب غیر از مدیر کل؛ مدیر شعبه فقط برای کارکنان شعبهٔ خود)
 * هیچ‌کس روی خودش یا روی SUPER_ADMIN عمل نمی‌کند.
 */
export function canManageTarget(actor: U, target: U, action: 'staff' | 'unlock' = 'staff'): boolean {
  if (actor.id === target.id) return false;
  if (target.role === 'SUPER_ADMIN') return false;
  if (actor.role === 'SUPER_ADMIN') return true;
  if (action === 'unlock' && actor.role === 'IT_ADMIN') return true;
  if (actor.role === 'CONSULAR_ADMIN') {
    if (!actor.consulateId || target.consulateId !== actor.consulateId) return false;
    return assignableRoles('CONSULAR_ADMIN').includes(target.role);
  }
  return false;
}

export type Assignment = { role: string; consulateId?: string | null; departmentCode?: string | null };
/** اعتبارسنجی ترکیب نقش/شعبه/بخش؛ پیام خطا یا null. */
export function validateAssignment(a: Assignment): string | null {
  if (!STAFF_ROLES.includes(a.role)) return 'نقش نامعتبر است.';
  if (a.role === 'IT_ADMIN') return a.consulateId ? 'مدیر فناوری اطلاعات به شعبه وابسته نیست.' : null;
  if (a.role === 'FINANCE' || a.role === 'SUPPORT_OFFICER') return null; // شعبه اختیاری (بدون شعبه = سراسری)
  if (!a.consulateId) return 'انتخاب شعبه برای این نقش الزامی است.';
  if (isSectionRole(a.role)) {
    return a.departmentCode === SECTION_ROLE_DEPT[a.role] ? null : 'این نقش فقط به بخش مخصوص خودش قابل تخصیص است.';
  }
  if ((a.role === 'DEPT_MANAGER' || a.role === 'OFFICER') && !a.departmentCode) return 'انتخاب بخش الزامی است.';
  return null;
}

/** مجوزهایی که فقط مدیر کل می‌تواند اعطا کند (جلوگیری از ارتقای پنهان). */
export const SUPER_ONLY_PERMS: Perm[] = ['users.manage', 'branch.manage', 'security.manage', 'it.manage', 'rate.manage', 'design.manage', 'seo.manage'];

/** رویدادهای ممیزی «محتوای پرونده» که گزارش فنی (it.logs) نباید نشان دهد. */
export const CASE_AUDIT_PREFIXES = ['REQUEST_', 'DOC_', 'INVOICE_', 'PAYMENT_', 'MESSAGE_', 'EXPORT_', 'SERVICE_'];
export const isCaseAudit = (action: string) => CASE_AUDIT_PREFIXES.some(p => action.startsWith(p));
