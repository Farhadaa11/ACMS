// هستهٔ خالص رویدادهای امنیتی: انواع، شدت، پاک‌سازی ورودی و شاخص‌های تشخیص (brute force، flood، probing). بدون دیتابیس.
import { createHash } from 'crypto';
import { redactLog } from './log-redact-core';
export const SECURITY_TYPES = ['LOGIN_FAILED', 'LOGIN_BLOCKED', 'RATE_LIMITED', 'ACCESS_DENIED', 'FACE_FAILED', 'ATTENDANCE_DENIED', 'DUPLICATE_RECEIPT', 'WEBAUTHN_REGISTRATION_STARTED', 'WEBAUTHN_REGISTERED', 'WEBAUTHN_AUTHENTICATION_FAILED', 'WEBAUTHN_AUTHENTICATION_SUCCEEDED', 'WEBAUTHN_CREDENTIAL_REMOVED', 'WEBAUTHN_CREDENTIAL_REVOKED'] as const;
export type SecurityType = typeof SECURITY_TYPES[number];
export type Severity = 'LOW' | 'MEDIUM' | 'HIGH';
export const SEVERITY: Record<SecurityType, Severity> = {
  LOGIN_FAILED: 'LOW', LOGIN_BLOCKED: 'MEDIUM', RATE_LIMITED: 'LOW', ACCESS_DENIED: 'MEDIUM', FACE_FAILED: 'MEDIUM', ATTENDANCE_DENIED: 'LOW', DUPLICATE_RECEIPT: 'MEDIUM',
  WEBAUTHN_REGISTRATION_STARTED: 'LOW', WEBAUTHN_REGISTERED: 'MEDIUM', WEBAUTHN_AUTHENTICATION_FAILED: 'MEDIUM', WEBAUTHN_AUTHENTICATION_SUCCEEDED: 'LOW', WEBAUTHN_CREDENTIAL_REMOVED: 'MEDIUM', WEBAUTHN_CREDENTIAL_REVOKED: 'HIGH',
};
/** اثرانگشت دستگاه: هش کوتاهِ UA + زبان؛ خود UA ذخیره نمی‌شود. */
export const deviceHash = (ua: string | null | undefined, lang: string | null | undefined) =>
  createHash('sha256').update(`${(ua || '').slice(0, 300)}|${(lang || '').slice(0, 64)}`).digest('hex').slice(0, 16);
/** نام کاربری فقط با قالب معتبر ثبت می‌شود؛ جلوی نشت رمزی که اشتباهاً در فیلد نام‌کاربری تایپ شده. */
export const safeUsername = (u: unknown) => (typeof u === 'string' && /^[a-z0-9._-]{3,64}$/i.test(u) ? u.toLowerCase() : 'invalid-format');
export const cleanDetail = (s: unknown, max = 300) => redactLog(s, max);

export type Ev = { type: string; ip: string | null; userId: string | null; createdAt: Date };
export type Indicator = { kind: 'BRUTE_FORCE' | 'FLOOD' | 'PROBING'; subject: string; count: number };
export const RULES = { bruteForce: { n: 5, ms: 15 * 60_000 }, flood: { n: 10, ms: 10 * 60_000 }, probing: { n: 3, ms: 15 * 60_000 } };

const countBy = (ev: Ev[], type: string, now: Date, ms: number, key: (e: Ev) => string | null) => {
  const m = new Map<string, number>();
  for (const e of ev) { if (e.type !== type || +now - +e.createdAt > ms || +e.createdAt > +now) continue; const k = key(e); if (k) m.set(k, (m.get(k) || 0) + 1); }
  return m;
};
export function indicators(ev: Ev[], now: Date): Indicator[] {
  const out: Indicator[] = [];
  for (const [k, c] of countBy(ev, 'LOGIN_FAILED', now, RULES.bruteForce.ms, e => e.ip)) if (c >= RULES.bruteForce.n) out.push({ kind: 'BRUTE_FORCE', subject: k, count: c });
  for (const [k, c] of countBy(ev, 'RATE_LIMITED', now, RULES.flood.ms, e => e.ip)) if (c >= RULES.flood.n) out.push({ kind: 'FLOOD', subject: k, count: c });
  for (const [k, c] of countBy(ev, 'ACCESS_DENIED', now, RULES.probing.ms, e => e.userId)) if (c >= RULES.probing.n) out.push({ kind: 'PROBING', subject: k, count: c });
  return out.sort((a, b) => b.count - a.count);
}
export function summarize(ev: Ev[]) {
  const byType: Record<string, number> = {}; const ips = new Map<string, number>();
  for (const e of ev) { byType[e.type] = (byType[e.type] || 0) + 1; if (e.ip && (e.type === 'LOGIN_FAILED' || e.type === 'RATE_LIMITED')) ips.set(e.ip, (ips.get(e.ip) || 0) + 1); }
  return { total: ev.length, byType, topIps: [...ips].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([ip, count]) => ({ ip, count })) };
}
