export const LOCK_GRACE_MS: number;
export const IDLE_LOGOUT_MS: number;
export function evaluateResume(input: { backgroundedAt: number | null; now: number; graceMs?: number; idleMs?: number }): 'NONE' | 'LOCK' | 'LOGOUT';
