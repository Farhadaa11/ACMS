/** App-lock decision after returning from background. Local convenience only; the server session is authoritative. */
export const LOCK_GRACE_MS = 60_000;      // background longer than this ⇒ require local unlock
export const IDLE_LOGOUT_MS = 15 * 60_000; // background longer than this ⇒ revoke server session and sign out

/** @returns {'NONE'|'LOCK'|'LOGOUT'} Invalid/clock-skewed input fails closed to LOCK. */
export function evaluateResume({ backgroundedAt, now, graceMs = LOCK_GRACE_MS, idleMs = IDLE_LOGOUT_MS }) {
  if (!Number.isFinite(backgroundedAt) || !Number.isFinite(now)) return 'LOCK';
  const elapsed = now - backgroundedAt;
  if (elapsed < 0) return 'LOCK';
  if (elapsed >= idleMs) return 'LOGOUT';
  return elapsed >= graceMs ? 'LOCK' : 'NONE';
}
