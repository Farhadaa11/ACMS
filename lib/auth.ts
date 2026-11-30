import { cookies, headers } from 'next/headers';
import { jwtVerify, SignJWT } from 'jose';
import { db } from './db';
import { randomUUID } from 'crypto';
import { pickClientIp, trustedHops } from './http-core';
import { appendAuditRow } from './audit-chain';
import { redactLog } from './log-redact-core';

const COOKIE = 'acms_session';
const SESSION_HOURS = 8;

function getSecret(): Uint8Array {
  const value = process.env.AUTH_SECRET;
  if (!value || Buffer.byteLength(value, 'utf8') < 32) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('AUTH_SECRET must be configured with at least 32 bytes in production.');
    }
    throw new Error('AUTH_SECRET is missing or shorter than 32 bytes. Configure it in .env.');
  }
  return new TextEncoder().encode(value);
}

export type SessionUser = { id: string; username: string; fullName: string; role: string; channel?: 'web' | 'mobile' };

/**
 * نشست JWT می‌سازد. شمارندهٔ sessionVersion کاربر در توکن می‌نشیند؛ با تغییر رمز (یا بازنشانی توسط مدیر)
 * این شمارنده زیاد می‌شود و همهٔ توکن‌های قبلی (مثلاً دستگاه دزدیده‌شده) بلافاصله باطل می‌شوند.
 */
export async function createSession(user: SessionUser) {
  const row = await db.user.findUnique({ where: { id: user.id }, select: { sessionVersion: true } });
  const token = await new SignJWT({ ...user, sv: row?.sessionVersion ?? 0 })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(getSecret());

  const cookieStore = await cookies();
  cookieStore.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * SESSION_HOURS,
  });
}

/**
 * نشست معتبر را برمی‌گرداند. امضای JWT کافی نیست: کاربر باید هنوز وجود داشته و فعال باشد و sessionVersion
 * توکن با دیتابیس برابر باشد. نقش و نام همیشه از دیتابیس می‌آید، نه از توکن (نقش تغییرکرده فوراً اثر می‌کند).
 */
export async function getSession(): Promise<SessionUser | null> {
  // Bearer mobile sessions are authoritative when Authorization is present: an invalid
  // bearer must never fall back to a browser cookie on the same request.
  const requestHeaders = await headers();
  const authorization = requestHeaders.get('authorization');
  if (authorization !== null) {
    const match = /^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(authorization);
    if (!match || requestHeaders.get('x-acms-channel') !== 'mobile') return null;
    try {
      const { getMobileDeps } = await import('./mobile/deps');
      const mobileSession = await getMobileDeps().sessions.authenticate(match[1]);
      if (!mobileSession) return null;
      const u = await db.user.findUnique({
        where: { id: mobileSession.userId },
        select: { id: true, username: true, fullName: true, role: true, active: true },
      });
      if (!u || !u.active || u.role !== 'CITIZEN') return null;
      return { id: u.id, username: u.username, fullName: u.fullName, role: u.role, channel: 'mobile' };
    } catch {
      return null;
    }
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret(), { algorithms: ['HS256'] });
    if (typeof payload.id !== 'string') return null;
    const u = await db.user.findUnique({
      where: { id: payload.id },
      select: { id: true, username: true, fullName: true, role: true, active: true, sessionVersion: true },
    });
    if (!u || !u.active) return null;
    if (u.sessionVersion !== (typeof payload.sv === 'number' ? payload.sv : 0)) return null;
    return { id: u.id, username: u.username, fullName: u.fullName, role: u.role, channel: 'web' };
  } catch {
    return null;
  }
}

/** نقش را از دیتابیس می‌خواند؛ حساب غیرفعال یا نقش تغییرکرده بلافاصله اثر می‌گذارد. */
export async function requireRole(roles: string[]) {
  const s = await getSession();
  if (!s || !roles.includes(s.role)) return null;
  return s;
}

async function requestIp(): Promise<string | undefined> {
  try {
    const h = await headers();
    const ip = pickClientIp(h.get('x-forwarded-for'), h.get('x-real-ip'), trustedHops());
    return ip === 'unknown' ? undefined : ip;
  } catch {
    return undefined;
  }
}

// صف محلی برای کاهش رقابت در یک process؛ PostgreSQL advisory lock در writeAuditTx چند instance را هماهنگ می‌کند.
let auditQueue:Promise<unknown>=Promise.resolve();

export function audit(userId: string | undefined, action: string, target?: string, detail?: string): Promise<void> {
  const job = auditQueue.then(() => writeAudit(userId, action, target, detail));
  auditQueue = job.catch(() => undefined);
  return job;
}

export async function writeAuditTx(tx: any, userId: string | undefined, action: string, target?: string, detail?: string): Promise<void> {
  await appendAuditRow(tx, {
    id: randomUUID(), userId: userId ?? null, action,
    target: target ? redactLog(target, 300) : null,
    ipAddress: (await requestIp()) ?? null,
    detail: detail ? redactLog(detail, 2000) : null,
  });
}

async function writeAudit(userId: string | undefined, action: string, target?: string, detail?: string) {
  await db.$transaction((tx) => writeAuditTx(tx, userId, action, target, detail));
}
