// هستهٔ خالص دسترسی به اسرار (رمز عبور و داده‌های بیومتریک خام) و سیاست رمز موقت. بدون دیتابیس؛ قابل آزمون.
// اصل: مدیر کنسولی (CONSULAR_ADMIN) می‌تواند عکس ۳×۴ کارمند شعبه را «ثبت/جایگزین» کند، اما هرگز آن را نمی‌خواند؛
// الگوی چهره (descriptor)، گزارش خام شواهد و هش رمز هیچ‌جا به هیچ نقشی از API برگردانده نمی‌شود.

export const SECRET_KEYS = [
  'passwordHash', 'password', 'descriptorEnc', 'descriptor', 'photoDescriptor', 'reportEnc', 'voiceCode',
  'photoStoredName', 'storedName', 'photoSha256', 'sha256', 'codeHash', 'token', 'temp', 'tempPassword',
] as const;
const SECRET_SET = new Set<string>(SECRET_KEYS);

/** حذف بازگشتی همهٔ کلیدهای حساس از هر شیء/آرایه قبل از ارسال به مرورگر (دفاع دوم؛ select دقیق دفاع اول است). */
export function stripSecrets<T>(value: T, depth = 0): T {
  if (depth > 8 || value === null || typeof value !== 'object') return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) return value.map(v => stripSecrets(v, depth + 1)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_SET.has(k)) continue;
    out[k] = stripSecrets(v, depth + 1);
  }
  return out as T;
}

type A = { id: string; role: string };
/** فقط خود شخص یا مدیر کل می‌تواند عکس مرجع بیومتریک یک کارمند را ببیند؛ مدیر شعبه/IT/مالی هرگز. */
export function canViewStaffBiometricPhoto(actor: A, targetUserId: string): boolean {
  return actor.id === targetUserId || actor.role === 'SUPER_ADMIN';
}
/** شواهد بیومتریک (خلاصهٔ ریسک، بدون الگو): مدیر کل و مدیر کنسولی دارای case.review. */
export function canReviewBiometricEvidence(actor: { role: string; permissions: readonly string[] }): boolean {
  return actor.role === 'SUPER_ADMIN' || (actor.role === 'CONSULAR_ADMIN' && actor.permissions.includes('case.review'));
}

/** دامنهٔ مجاز تصمیم بررسی هویت: SUPER_ADMIN همه؛ CONSULAR_ADMIN فقط شعبهٔ خودش و شهروندِ بدون شعبه (صف مرکزی ثبت‌نام).
 * شهروند هنگام ثبت‌نام هنوز consulateId ندارد؛ بدون قاعدهٔ null صف برای مدیر کنسولی همیشه خالی و تصمیم ناممکن بود. */
export function reviewScopeAllows(actor: { role: string; consulateId?: string | null }, userConsulateId: string | null | undefined): boolean {
  if (actor.role === 'SUPER_ADMIN') return true;
  if (actor.role !== 'CONSULAR_ADMIN' || !actor.consulateId) return false;
  return userConsulateId == null || userConsulateId === actor.consulateId;
}

/** پس از APPROVE انسانی: فعال‌سازی فقط اگر ایمیل قبلاً تأیید شده باشد؛ تأیید چهره هرگز جایگزین تأیید ایمیل نمی‌شود. */
export function activationOnApprove(user: { active: boolean; emailVerifiedAt: Date | null }): boolean {
  return user.active || user.emailVerifiedAt != null;
}

// ---------------- رمز موقت ----------------
export const TEMP_PASSWORD_TTL_MS = 24 * 3600_000;
export type TempState = { mustChangePassword: boolean; tempPasswordExpiresAt: Date | null };
/** 'OK' عادی؛ 'MUST_CHANGE' فقط اجازهٔ تغییر رمز؛ 'EXPIRED' رمز موقت منقضی (ورود ممنوع تا بازنشانی مجدد). */
export function tempPasswordStatus(u: TempState, now: Date): 'OK' | 'MUST_CHANGE' | 'EXPIRED' {
  if (!u.mustChangePassword) return 'OK';
  if (u.tempPasswordExpiresAt && +u.tempPasswordExpiresAt <= +now) return 'EXPIRED';
  return 'MUST_CHANGE';
}
export const tempPasswordFields = (now: Date) => ({ mustChangePassword: true, tempPasswordExpiresAt: new Date(+now + TEMP_PASSWORD_TTL_MS) });
export const clearTempFields = { mustChangePassword: false, tempPasswordExpiresAt: null as Date | null };
