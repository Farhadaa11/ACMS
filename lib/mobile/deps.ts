// Mobile auth adapter: reuses existing web credential policy primitives.
// OTP-required and temporary-password accounts stay blocked until their mobile flows are integrated.
import { createHmac, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from '@/lib/db';
import { audit } from '@/lib/auth';
import { rateLimitShared } from '@/lib/ratelimit-shared';
import { createSessionService } from './session-core';
import type { LoginDeps, WebAuthPort } from './login-core';
import { prismaChallengeStore, prismaDeviceStore, prismaSessionStore } from './prisma-store';
import { isLocked } from '@/lib/login-policy';
import { recordLoginFailure } from '@/lib/login-failure';
import { tempPasswordStatus } from '@/lib/biometric-access-core';
import { otpRequirement } from '@/lib/otp-login';


function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}
function integerEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name] ?? String(fallback);
  if (!/^[0-9]+$/.test(raw)) throw new Error(`${name} must be a positive integer`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error(`${name} must be between ${min} and ${max}`);
  return value;
}
let cached: LoginDeps | null = null;
export function getMobileDeps(): LoginDeps {
  if (cached) return cached;
  const pepper = required('MOBILE_TOKEN_PEPPER');
  if (Buffer.byteLength(pepper, 'utf8') < 32) throw new Error('MOBILE_TOKEN_PEPPER must be at least 32 bytes');

  // Mobile reuses the web password/lock/temporary-password policy. OTP-required
  // accounts remain fail-closed until the mobile OTP challenge is fully wired.
  let dummyHash: string | undefined;
  const dummy = () => dummyHash ??= bcrypt.hashSync('acms-mobile-timing-equalizer', 12);
  const web: WebAuthPort = {
    verifyCredentials: async ({ username, password }) => {
      const normalized = username.trim().toLowerCase();
      const u = await db.user.findUnique({ where: { username: normalized } });
      const passwordOk = await bcrypt.compare(password, u?.passwordHash ?? dummy());
      if (!u || !u.active || isLocked(u) || tempPasswordStatus(u as any, new Date()) !== 'OK') {
        if (u) await audit(u.id, 'MOBILE_LOGIN_BLOCKED', 'mobile-auth', 'inactive/locked/temporary-password-policy');
        return { status: 'INVALID' };
      }
      if (!passwordOk) {
        await recordLoginFailure(db, u.id);
        await audit(u.id, 'MOBILE_LOGIN_FAILED', 'mobile-auth', 'password');
        return { status: 'INVALID' };
      }
      // Do not bypass Rubika OTP: linked or required OTP accounts are rejected until
      // the mobile OTP challenge/verification path is integrated.
      const otp = await otpRequirement(u);
      if (otp !== 'NONE') {
        await audit(u.id, 'MOBILE_LOGIN_BLOCKED', 'mobile-auth', `otp-policy:${otp}`);
        return { status: 'INVALID' };
      }
      await db.user.update({ where: { id: u.id }, data: { failedLogins: 0, lockedUntil: null } });
      return { status: 'OK', user: { id: u.id, role: u.role } };
    },
    verifyMfa: async () => 'INVALID', // Citizens do not use staff TOTP MFA.
    isUserAllowed: async (userId) => {
      const u = await db.user.findUnique({ where: { id: userId }, select: { active: true, role: true, lockedUntil: true } });
      return !!u && u.active && u.role === 'CITIZEN' && (!u.lockedUntil || u.lockedUntil <= new Date());
    },
  };
  const sessions = createSessionService(prismaSessionStore(db), {
    pepper,
    accessTtlMs: integerEnv('MOBILE_ACCESS_TTL_SEC', 600, 60, 3600) * 1000,
    idleMs: integerEnv('MOBILE_IDLE_DAYS', 14, 1, 90) * 86_400_000,
    absoluteMs: integerEnv('MOBILE_ABSOLUTE_DAYS', 30, 1, 180) * 86_400_000,
    reuseGraceMs: integerEnv('MOBILE_REUSE_GRACE_SEC', 10, 0, 60) * 1000,
  }, {
    userGate: web.isUserAllowed,
    deviceGate: async (userId, deviceId) => {
      const device = await db.mobileDevice.findUnique({ where: { id: deviceId }, select: { userId: true, revokedAt: true } });
      return !!device && device.userId === userId && device.revokedAt === null;
    },
  });

  cached = {
    sessions,
    web,
    challenges: prismaChallengeStore(db),
    devices: prismaDeviceStore(db),
    limiter: {
      consume: async (key) => {
        const max = key.includes(':acct:') ? 8 : key.includes(':dev:') ? 12 : key.includes(':mfa:ch:') ? 5 : key.includes(':mfa:ip:') ? 10 : 20;
        const r = await rateLimitShared(`mobile:${key}`, max, 10 * 60_000);
        return { allowed: r.ok, retryAfterSec: r.retryAfter };
      },
    },
    audit: async (event, data) => audit(data.userId, event, `mobile:${data.requestId}`, `ipHash=${data.ipHash}${data.reason ? `;reason=${data.reason}` : ''}`),
    hashKey: (value) => createHmac('sha256', pepper).update(`acms-mobile:v1:${value}`).digest('hex'),
    randomId: () => randomBytes(32).toString('base64url'),
  };
  return cached;
}
