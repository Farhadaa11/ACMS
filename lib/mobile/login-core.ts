// منطق ورود/MFA/refresh/logout موبایل. هیچ منطق رمزعبور جدیدی اینجا نیست:
// بررسی رمز، قفل حساب و MFA همه از طریق WebAuthPort به همان کد ورود وب سپرده می‌شود.
// سیاست FACE_LOGIN_MODE برای ورود موبایل همانند وب اعمال می‌شود: قبل از صدور توکن، اگر چهره الزامی باشد،
// چالش چهره ساخته و faceRequired برگردانده می‌شود و توکن صادر نمی‌شود.
import type { SessionService } from './session-core';
import { db } from '@/lib/db';
import { faceRequirement, newChallenge } from '@/lib/login-flow';

export type Verified = { id: string; role: string };
export interface WebAuthPort {
  /** باید دقیقاً همان گیت‌های ورود وب (رمز، قفل، وضعیت حساب، شمارش تلاش ناموفق) را اجرا کند و برای کاربر ناموجود هم bcrypt ساختگی بزند. */
  verifyCredentials(i: { username: string; password: string; challengeId: string; ip: string }): Promise<
    { status: 'OK'; user: Verified } | { status: 'MFA_REQUIRED'; user: Verified } |
    { status: 'MFA_SETUP_REQUIRED'; user: Verified } | { status: 'MFA_RATE_LIMITED'; user: Verified } |
    { status: 'MFA_DELIVERY_FAILED'; user: Verified } | { status: 'INVALID' } | { status: 'LOCKED' }>;
  verifyMfa(userId: string, code: string, challengeId: string): Promise<'OK' | 'INVALID' | 'LOCKED'>;
  /** فعال، قفل‌نشده، نقش مجاز؛ در هر refresh و تکمیل MFA دوباره بررسی می‌شود. */
  isUserAllowed(userId: string): Promise<boolean>;
}
export interface Limiter { consume(key: string): Promise<{ allowed: boolean; retryAfterSec?: number }> }
export type Challenge = { idHash: string; userId: string; deviceId: string; deviceLabel: string; platform: string; appVersion: string; ipHash: string; expiresAt: number; attempts: number };
export interface ChallengeStore {
  create(c: Omit<Challenge, 'attempts'>): Promise<void>;
  get(idHash: string): Promise<Challenge | null>;
  addAttempt(idHash: string, maxAttempts: number): Promise<number>;
  /** اتمیک و یک‌بارمصرف: فقط بار اول true. */
  consume(idHash: string): Promise<boolean>;
}
export interface DeviceStore { upsert(d: { id: string; userId: string; label: string; platform: string; appVersion: string }): Promise<void> }
export type AuditFn = (event: string, data: { userId?: string; requestId: string; ipHash: string; reason?: string }) => Promise<void> | void;
export type LoginDeps = {
  sessions: SessionService; web: WebAuthPort; limiter: Limiter; challenges: ChallengeStore; devices: DeviceStore; audit: AuditFn;
  hashKey: (v: string) => string; randomId: () => string;
  now?: () => number; sleep?: (ms: number) => Promise<void>; minFailureMs?: number; challengeTtlMs?: number; maxMfaAttempts?: number;
};
export type Out = { http: number; body: Record<string, unknown>; headers?: Record<string, string> };
export type Req = { body: unknown; ip: string; userAgent: string; requestId: string };

const DEVICE_ID = /^[A-Za-z0-9_-]{22,64}$/;
const CHALLENGE_ID = /^[A-Za-z0-9_-]{32,128}$/;
const MSG: Record<string, string> = {
  BAD_REQUEST: 'Invalid request.', INVALID_CREDENTIALS: 'Invalid credentials.', ACCOUNT_LOCKED: 'Account locked.', RATE_LIMITED: 'Too many attempts.',
  ROLE_NOT_ALLOWED: 'Not allowed.', MFA_INVALID: 'Invalid code.', MFA_CHALLENGE_EXPIRED: 'Verification expired.', INVALID_TOKEN: 'Invalid token.',
  MFA_SETUP_REQUIRED: 'A required verification method is not configured.', MFA_DELIVERY_FAILED: 'The verification code could not be sent.',
  FACE_ENROLL_REQUIRED: 'Face enrollment is required before signing in.',
};
const err = (http: number, code: string, requestId: string, headers?: Record<string, string>): Out => ({ http, body: { error: MSG[code], code, requestId }, headers });
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, min: number, max: number): v is string => typeof v === 'string' && v.length >= min && v.length <= max;

async function pad(d: LoginDeps, startedAt: number) {
  const floor = d.minFailureMs ?? 300; const now = d.now ?? Date.now;
  const left = floor - (now() - startedAt);
  if (left > 0) await (d.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms))))(left); // زمان پاسخ شکست‌ها یکسان
}
async function limited(d: LoginDeps, keys: string[]): Promise<number | null> {
  let worst: number | null = null;
  for (const k of keys) { const r = await d.limiter.consume(k); if (!r.allowed) worst = Math.max(worst ?? 0, r.retryAfterSec ?? 60); }
  return worst;
}
function deviceOf(b: Record<string, unknown>) {
  if (!str(b.deviceId, 22, 64) || !DEVICE_ID.test(b.deviceId)) return null;
  return {
    id: b.deviceId,
    label: typeof b.deviceLabel === 'string' ? b.deviceLabel.slice(0, 80) : '',
    platform: typeof b.platform === 'string' ? b.platform.slice(0, 20) : '',
    appVersion: typeof b.appVersion === 'string' ? b.appVersion.slice(0, 20) : '',
  };
}
type Dev = { id: string; label: string; platform: string; appVersion: string };
async function complete(d: LoginDeps, user: Verified, dev: Dev, ipHash: string, r: Req): Promise<Out> {
  await d.devices.upsert({ ...dev, userId: user.id });
  const tokens = await d.sessions.create({ userId: user.id, deviceId: dev.id, ipHash, userAgent: r.userAgent });
  await d.audit('MOBILE_LOGIN_OK', { userId: user.id, requestId: r.requestId, ipHash });
  return { http: 200, body: { ...tokens, requestId: r.requestId } };
}

export async function handleLogin(d: LoginDeps, r: Req): Promise<Out> {
  const started = (d.now ?? Date.now)(); const ipHash = d.hashKey(r.ip);
  const fail = async (http: number, code: string, headers?: Record<string, string>, userId?: string) => {
    await d.audit('MOBILE_LOGIN_FAIL', { userId, requestId: r.requestId, ipHash, reason: code });
    await pad(d, started); return err(http, code, r.requestId, headers);
  };
  if (!obj(r.body) || !str(r.body.username, 3, 64) || !str(r.body.password, 8, 128)) return fail(400, 'BAD_REQUEST');
  const dev = deviceOf(r.body); if (!dev) return fail(400, 'BAD_REQUEST');
  const username = r.body.username.trim().toLowerCase();
  const wait = await limited(d, [`m:ip:${ipHash}`, `m:acct:${d.hashKey(username)}`, `m:dev:${dev.id}`]);
  if (wait !== null) return fail(429, 'RATE_LIMITED', { 'Retry-After': String(wait) });

  const challengeId = d.randomId();
  const v = await d.web.verifyCredentials({ username: r.body.username.trim(), password: r.body.password, challengeId, ip: r.ip });
  if (v.status === 'INVALID') return fail(401, 'INVALID_CREDENTIALS');
  if (v.status === 'LOCKED') return fail(423, 'ACCOUNT_LOCKED');
  if (v.user.role !== 'CITIZEN') return fail(403, 'ROLE_NOT_ALLOWED', undefined, v.user.id); // فقط پس از رمز درست
  if (v.status === 'MFA_SETUP_REQUIRED') return fail(403, 'MFA_SETUP_REQUIRED', undefined, v.user.id);
  if (v.status === 'MFA_RATE_LIMITED') return fail(429, 'RATE_LIMITED', { 'Retry-After': '60' }, v.user.id);
  if (v.status === 'MFA_DELIVERY_FAILED') return fail(503, 'MFA_DELIVERY_FAILED', undefined, v.user.id);
  if (v.status === 'MFA_REQUIRED') {
    await d.challenges.create({ idHash: d.hashKey(challengeId), userId: v.user.id, deviceId: dev.id, deviceLabel: dev.label, platform: dev.platform, appVersion: dev.appVersion, ipHash, expiresAt: (d.now ?? Date.now)() + (d.challengeTtlMs ?? 5 * 60_000) });
    return { http: 200, body: { mfaRequired: true, challengeId, requestId: r.requestId } };
  }

  // سیاست احراز هویت چهره (FACE_LOGIN_MODE): همانند وب، قبل از صدور توکن موبایل چهره بررسی می‌شود.
  const faceNeed = await faceRequirement({ id: v.user.id, role: v.user.role });
  if (faceNeed === 'BLOCK') {
    await d.audit('MOBILE_LOGIN_BLOCKED', { userId: v.user.id, requestId: r.requestId, ipHash, reason: 'face-enroll-required' });
    await pad(d, started);
    return err(403, 'FACE_ENROLL_REQUIRED', r.requestId);
  }
  if (faceNeed === 'VERIFY') {
    const fc = await newChallenge('LOGIN', v.user.id, r.ip, 'PASSWORD');
    // نگهداری deviceId در progress چالش برای بایند کردن نشست موبایل در face-complete
    await db.faceChallenge.update({ where: { id: fc.id }, data: { progress: JSON.stringify({ deviceId: dev.id }) } });
    await d.audit('MOBILE_LOGIN_FACE_REQUIRED', { userId: v.user.id, requestId: r.requestId, ipHash, reason: 'challenge-created' });
    return { http: 200, body: { faceRequired: true, challengeId: fc.id, steps: fc.steps, voiceCode: fc.voiceCode, expiresAt: fc.expiresAt, requestId: r.requestId } };
  }

  return complete(d, v.user, dev, ipHash, r);
}

export async function handleMfaVerify(d: LoginDeps, r: Req): Promise<Out> {
  const started = (d.now ?? Date.now)(); const ipHash = d.hashKey(r.ip); const max = d.maxMfaAttempts ?? 5;
  const fail = async (http: number, code: string, headers?: Record<string, string>, userId?: string) => {
    await d.audit('MOBILE_LOGIN_FAIL', { userId, requestId: r.requestId, ipHash, reason: code });
    await pad(d, started); return err(http, code, r.requestId, headers);
  };
  if (!obj(r.body) || !str(r.body.challengeId, 32, 128) || !CHALLENGE_ID.test(r.body.challengeId) || !str(r.body.code, 4, 16)) return fail(400, 'BAD_REQUEST');
  const idHash = d.hashKey(r.body.challengeId);
  const wait = await limited(d, [`m:mfa:ip:${ipHash}`, `m:mfa:ch:${idHash}`]);
  if (wait !== null) return fail(429, 'RATE_LIMITED', { 'Retry-After': String(wait) });
  const c = await d.challenges.get(idHash);
  if (!c || c.expiresAt <= (d.now ?? Date.now)() || c.attempts >= max) return fail(401, 'MFA_CHALLENGE_EXPIRED');
  if (!(await d.web.isUserAllowed(c.userId))) { await d.challenges.consume(idHash); return fail(403, 'ROLE_NOT_ALLOWED', undefined, c.userId); }
  const res = await d.web.verifyMfa(c.userId, r.body.code, r.body.challengeId);
  if (res === 'LOCKED') { await d.challenges.consume(idHash); return fail(423, 'ACCOUNT_LOCKED', undefined, c.userId); }
  if (res !== 'OK') {
    const n = await d.challenges.addAttempt(idHash, max);
    if (n >= max) await d.challenges.consume(idHash);
    return fail(401, 'MFA_INVALID', undefined, c.userId);
  }
  if (!(await d.challenges.consume(idHash))) return fail(401, 'MFA_CHALLENGE_EXPIRED'); // دوبار مصرف / رقابت

  // سیاست چهره همان مسیر غیر-MFA: پس از MFA موفق، چهره قبل از صدور توکن بررسی شود.
  const faceNeed = await faceRequirement({ id: c.userId, role: 'CITIZEN' });
  if (faceNeed === 'BLOCK') {
    await d.audit('MOBILE_LOGIN_BLOCKED', { userId: c.userId, requestId: r.requestId, ipHash, reason: 'face-enroll-required' });
    await pad(d, started);
    return err(403, 'FACE_ENROLL_REQUIRED', r.requestId);
  }
  if (faceNeed === 'VERIFY') {
    const fc = await newChallenge('LOGIN', c.userId, r.ip, 'PASSWORD');
    await db.faceChallenge.update({ where: { id: fc.id }, data: { progress: JSON.stringify({ deviceId: c.deviceId }) } });
    await d.audit('MOBILE_LOGIN_FACE_REQUIRED', { userId: c.userId, requestId: r.requestId, ipHash, reason: 'challenge-created' });
    return { http: 200, body: { faceRequired: true, challengeId: fc.id, steps: fc.steps, voiceCode: fc.voiceCode, expiresAt: fc.expiresAt, requestId: r.requestId } };
  }

  return complete(d, { id: c.userId, role: 'CITIZEN' }, { id: c.deviceId, label: c.deviceLabel, platform: c.platform, appVersion: c.appVersion }, ipHash, r);
}

export async function handleRefresh(d: LoginDeps, r: Req): Promise<Out> {
  const ipHash = d.hashKey(r.ip);
  const wait = await limited(d, [`m:rf:ip:${ipHash}`]);
  if (wait !== null) return err(429, 'RATE_LIMITED', r.requestId, { 'Retry-After': String(wait) });
  const token = obj(r.body) ? r.body.refreshToken : undefined;
  const res = await d.sessions.refresh(token, { ipHash, userAgent: r.userAgent });
  if (res.ok) { await d.audit('MOBILE_REFRESH', { userId: res.userId, requestId: r.requestId, ipHash }); return { http: 200, body: { ...res.tokens, requestId: r.requestId } }; }
  if (res.reason === 'REUSE_DETECTED') await d.audit('MOBILE_REUSE_DETECTED', { userId: res.userId, requestId: r.requestId, ipHash });
  return err(401, 'INVALID_TOKEN', r.requestId); // دلیل افشا نمی‌شود
}

export async function handleLogout(d: LoginDeps, r: Req): Promise<Out> {
  const ipHash = d.hashKey(r.ip);
  const out = await d.sessions.logout(obj(r.body) ? r.body.refreshToken : undefined);
  if (out.userId) await d.audit('MOBILE_LOGOUT', { userId: out.userId, requestId: r.requestId, ipHash });
  return { http: 200, body: { ok: true, requestId: r.requestId } }; // idempotent
}
