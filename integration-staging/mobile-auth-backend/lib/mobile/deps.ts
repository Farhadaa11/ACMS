// Shared infrastructure adapter for mobile session storage, rate limiting, and audit.
// Credential/MFA policy intentionally remains fail-closed until it is extracted from
// the existing web login flow and shared by both channels.
import { createHmac, randomBytes } from 'node:crypto';
import { db } from '@/lib/db';
import { audit } from '@/lib/auth';
import { rateLimitShared } from '@/lib/ratelimit-shared';
import { createSessionService } from './session-core';
import type { LoginDeps, WebAuthPort } from './login-core';
import { prismaChallengeStore, prismaDeviceStore, prismaSessionStore } from './prisma-store';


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

  // Deliberately fail closed: do not create an alternate mobile password/MFA policy.
  // These adapters will be replaced by shared pure auth functions used by web and mobile.
  const web: WebAuthPort = {
    verifyCredentials: async () => ({ status: 'INVALID' }),
    verifyMfa: async () => 'INVALID',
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
  }, { userGate: web.isUserAllowed });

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
