// هستهٔ خالص حضور و غیاب کارکنان (بدون دیتابیس): تصمیم ورود/خروج، شیفت‌های معلق، احراز چهره و دامنهٔ دید.
export const MAX_SHIFT_MS = 16 * 3_600_000; // شیفت بازتر از این «معلق» است و به‌صورت FLAGGED بسته می‌شود
export type OpenShift = { id: string; checkInAt: Date } | null;
export const isStale = (open: OpenShift, now: Date) => !!open && +now - +open.checkInAt > MAX_SHIFT_MS;

export type InDecision = { ok: true; closeStaleId?: string } | { ok: false; code: 'ALREADY_IN' };
export function decideCheckIn(open: OpenShift, now: Date): InDecision {
  if (!open) return { ok: true };
  return isStale(open, now) ? { ok: true, closeStaleId: open.id } : { ok: false, code: 'ALREADY_IN' };
}
export type OutDecision = { ok: true; flagged: boolean } | { ok: false; code: 'NOT_IN' };
export function decideCheckOut(open: OpenShift, now: Date): OutDecision {
  return open ? { ok: true, flagged: isStale(open, now) } : { ok: false, code: 'NOT_IN' };
}
export const workedMinutes = (a: Date, b: Date) => Math.max(0, Math.round((+b - +a) / 60_000));

/** نقش‌هایی که چهره برای حضور لازم دارند: ATTENDANCE_FACE_ROLES (جداشده با ویرگول) یا «*» برای همهٔ کارکنان. شهروند هرگز حضور ندارد. */
export function faceRequiredFor(role: string, list: string | undefined | null): boolean {
  if (role === 'CITIZEN') return false;
  const t = (list || '').split(',').map(x => x.trim()).filter(Boolean);
  return t.includes('*') || t.includes(role);
}
/** fail-closed: اگر چهره لازم است ولی تأیید زندهٔ معتبری برای همین نشست نیست، ورود حضور رد می‌شود. */
export const faceGate = (required: boolean, hasRecentAccept: boolean) => !required || hasRecentAccept;

export type AttScope = { kind: 'all' } | { kind: 'branch'; consulateId: string } | { kind: 'none' };
/** IT و مدیر کل همهٔ مراکز را می‌بینند (بدون هیچ دسترسی به پرونده‌ها)؛ مدیر شعبه فقط مرکز خود؛ بقیه هیچ. */
export function attendanceScope(role: string, consulateId: string | null | undefined, canView: boolean): AttScope {
  if (!canView) return { kind: 'none' };
  if (role === 'SUPER_ADMIN' || role === 'IT_ADMIN') return { kind: 'all' };
  if (role === 'CONSULAR_ADMIN' && consulateId) return { kind: 'branch', consulateId };
  return { kind: 'none' };
}
export function clampDays(v: unknown, def = 7, max = 92): number {
  const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : def;
}
