// هستهٔ نشست موبایل: توکن‌های opaque، چرخش اتمیک refresh، تشخیص استفادهٔ مجدد، ابطال خانواده.
// عمداً بدون وابستگی به Next/Prisma؛ فقط node:crypto. ذخیره‌سازی از طریق SessionStore (پورت).
import { createHmac, randomBytes, randomUUID } from 'node:crypto';

export type SessionRow = {
  id: string; userId: string; deviceId: string; familyId: string;
  refreshHash: string; accessHash: string;
  accessExpiresAt: number; idleExpiresAt: number; absoluteExpiresAt: number;
  createdAt: number; lastUsedAt: number;
  rotatedAt: number | null; revokedAt: number | null; revokedReason: string | null;
  ipHash: string; userAgent: string;
};
export interface SessionStore {
  insert(row: SessionRow): Promise<void>;
  findByRefreshHash(h: string): Promise<SessionRow | null>;
  findByAccessHash(h: string): Promise<SessionRow | null>;
  /** اتمیک: فقط اگر rotatedAt=null و revokedAt=null و idle/absolute منقضی نشده باشد rotatedAt را ست می‌کند؛ true اگر دقیقاً یک سطر عوض شد. */
  rotateCas(id: string, now: number): Promise<boolean>;
  revokeFamily(familyId: string, reason: string, now: number): Promise<void>;
  revokeAllForUser(userId: string, reason: string, now: number): Promise<void>;
}
export type SessionConfig = { pepper: string; accessTtlMs: number; idleMs: number; absoluteMs: number; reuseGraceMs: number };
export type Tokens = { accessToken: string; refreshToken: string; expiresIn: number };
export type SessionCtx = { ipHash: string; userAgent: string };
export type RefreshResult =
  | { ok: true; tokens: Tokens; userId: string; deviceId: string; familyId: string }
  | { ok: false; reason: 'INVALID' | 'REUSE_DETECTED' | 'USER_BLOCKED'; userId?: string };
export interface SessionService {
  create(input: { userId: string; deviceId: string } & SessionCtx): Promise<Tokens>;
  refresh(refreshToken: unknown, ctx: SessionCtx): Promise<RefreshResult>;
  authenticate(accessToken: unknown): Promise<{ userId: string; deviceId: string; sessionId: string } | null>;
  logout(refreshToken: unknown): Promise<{ userId?: string }>;
  logoutAll(userId: string): Promise<void>;
}

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{32,128}$/;

export function createSessionService(
  store: SessionStore, cfg: SessionConfig,
  deps: { now?: () => number; userGate: (userId: string) => Promise<boolean>; deviceGate?: (userId: string, deviceId: string) => Promise<boolean> },
): SessionService {
  if (typeof cfg.pepper !== 'string' || cfg.pepper.length < 32) throw new Error('MOBILE_TOKEN_PEPPER must be at least 32 characters');
  const now = deps.now ?? Date.now;
  const gen = () => randomBytes(32).toString('base64url'); // 256 bit از CSPRNG
  // دامنهٔ جدا برای access/refresh: هش یکی هرگز با دیگری برابر نمی‌شود.
  const h = (label: 'refresh' | 'access', token: string) => createHmac('sha256', cfg.pepper).update(`${label}:${token}`).digest('hex');

  async function mint(base: { userId: string; deviceId: string; familyId: string; absoluteExpiresAt: number } & SessionCtx, t: number): Promise<Tokens> {
    const refreshToken = gen(); const accessToken = gen();
    await store.insert({
      id: randomUUID(), userId: base.userId, deviceId: base.deviceId, familyId: base.familyId,
      refreshHash: h('refresh', refreshToken), accessHash: h('access', accessToken),
      accessExpiresAt: t + cfg.accessTtlMs, idleExpiresAt: Math.min(t + cfg.idleMs, base.absoluteExpiresAt), absoluteExpiresAt: base.absoluteExpiresAt,
      createdAt: t, lastUsedAt: t, rotatedAt: null, revokedAt: null, revokedReason: null, ipHash: base.ipHash, userAgent: base.userAgent.slice(0, 200),
    });
    return { accessToken, refreshToken, expiresIn: Math.floor(cfg.accessTtlMs / 1000) };
  }

  return {
    async create(input) {
      const t = now();
      return mint({ ...input, familyId: randomUUID(), absoluteExpiresAt: t + cfg.absoluteMs }, t);
    },
    async refresh(refreshToken, ctx) {
      if (typeof refreshToken !== 'string' || !TOKEN_SHAPE.test(refreshToken)) return { ok: false, reason: 'INVALID' };
      const t = now();
      const row = await store.findByRefreshHash(h('refresh', refreshToken));
      if (!row || row.revokedAt !== null) return { ok: false, reason: 'INVALID' };
      if (row.rotatedAt !== null) {
        // رقابت مشروع (دو درخواست هم‌زمان) در پنجرهٔ کوتاه: فقط رد؛ بعد از آن = سرقت احتمالی ⇒ ابطال کل خانواده.
        if (t - row.rotatedAt <= cfg.reuseGraceMs) return { ok: false, reason: 'INVALID' };
        await store.revokeFamily(row.familyId, 'REUSE_DETECTED', t);
        return { ok: false, reason: 'REUSE_DETECTED', userId: row.userId };
      }
      if (row.idleExpiresAt <= t || row.absoluteExpiresAt <= t) return { ok: false, reason: 'INVALID' };
      if (!(await deps.userGate(row.userId)) || (deps.deviceGate && !(await deps.deviceGate(row.userId, row.deviceId)))) {
        await store.revokeFamily(row.familyId, 'USER_OR_DEVICE_BLOCKED', t);
        return { ok: false, reason: 'USER_BLOCKED', userId: row.userId };
      }
      if (!(await store.rotateCas(row.id, t))) return { ok: false, reason: 'INVALID' }; // رقابت را دیگری برد
      const tokens = await mint({ userId: row.userId, deviceId: row.deviceId, familyId: row.familyId, absoluteExpiresAt: row.absoluteExpiresAt, ...ctx }, t);
      return { ok: true, tokens, userId: row.userId, deviceId: row.deviceId, familyId: row.familyId };
    },
    async authenticate(accessToken) {
      if (typeof accessToken !== 'string' || !TOKEN_SHAPE.test(accessToken)) return null;
      const t = now();
      const row = await store.findByAccessHash(h('access', accessToken));
      if (!row || row.revokedAt !== null || row.rotatedAt !== null) return null;
      if (!(await deps.userGate(row.userId)) || (deps.deviceGate && !(await deps.deviceGate(row.userId, row.deviceId)))) {
        await store.revokeFamily(row.familyId, 'USER_OR_DEVICE_BLOCKED', t);
        return null;
      }
      if (row.accessExpiresAt <= t || row.idleExpiresAt <= t || row.absoluteExpiresAt <= t) return null;
      return { userId: row.userId, deviceId: row.deviceId, sessionId: row.id };
    },
    async logout(refreshToken) {
      if (typeof refreshToken !== 'string' || !TOKEN_SHAPE.test(refreshToken)) return {};
      const row = await store.findByRefreshHash(h('refresh', refreshToken));
      if (!row) return {};
      await store.revokeFamily(row.familyId, 'LOGOUT', now()); // idempotent
      return { userId: row.userId };
    },
    async logoutAll(userId) { await store.revokeAllForUser(userId, 'LOGOUT_ALL', now()); },
  };
}
