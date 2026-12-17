// سیاست قفل موقت حساب پس از ورود ناموفق؛ خالص و قابل آزمون.
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MS = 15 * 60_000;

export type LockState = { failedLogins: number; lockedUntil: Date | null };

export const isLocked = (u: LockState, now = new Date()): boolean =>
  !!u.lockedUntil && u.lockedUntil.getTime() > now.getTime();

/**
 * وضعیت جدید پس از یک رمز اشتباه.
 * اگر قفل قبلی تمام شده باشد، شمارش از صفر شروع می‌شود؛ وگرنه اولین اشتباه پس از پایان قفل
 * (شمارنده هنوز ۵ بود) بلافاصله دوباره حساب را ۱۵ دقیقه قفل می‌کرد.
 */
export function afterFailure(u: LockState, now = new Date()): LockState {
  const expired = !!u.lockedUntil && u.lockedUntil.getTime() <= now.getTime();
  const failedLogins = (expired ? 0 : u.failedLogins) + 1;
  return { failedLogins, lockedUntil: failedLogins >= MAX_FAILED_LOGINS ? new Date(now.getTime() + LOCK_MS) : null };
}
