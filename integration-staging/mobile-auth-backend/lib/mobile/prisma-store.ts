// قالب (اجرا/تست نشده در این محیط: Prisma و schema واقعی در دسترس نبود). پس از `prisma generate` با schema واقعی تایپ‌چک شود.
import type { PrismaClient } from '@prisma/client';
import type { SessionRow, SessionStore } from './session-core';
import type { Challenge, ChallengeStore, DeviceStore } from './login-core';

const D = (ms: number) => new Date(ms);
const M = (d: Date | null) => (d ? d.getTime() : null);
const toRow = (r: any): SessionRow => ({
  ...r, accessExpiresAt: r.accessExpiresAt.getTime(), idleExpiresAt: r.idleExpiresAt.getTime(), absoluteExpiresAt: r.absoluteExpiresAt.getTime(),
  createdAt: r.createdAt.getTime(), lastUsedAt: r.lastUsedAt.getTime(), rotatedAt: M(r.rotatedAt), revokedAt: M(r.revokedAt),
});
export function prismaSessionStore(db: PrismaClient): SessionStore {
  return {
    async insert(r) { await db.mobileSession.create({ data: { ...r, accessExpiresAt: D(r.accessExpiresAt), idleExpiresAt: D(r.idleExpiresAt), absoluteExpiresAt: D(r.absoluteExpiresAt), createdAt: D(r.createdAt), lastUsedAt: D(r.lastUsedAt), rotatedAt: null, revokedAt: null } }); },
    async findByRefreshHash(h) { const r = await db.mobileSession.findUnique({ where: { refreshHash: h } }); return r ? toRow(r) : null; },
    async findByAccessHash(h) { const r = await db.mobileSession.findUnique({ where: { accessHash: h } }); return r ? toRow(r) : null; },
    async rotateCas(id, now) { // یک UPDATE شرطی = اتمیک در PostgreSQL
      const r = await db.mobileSession.updateMany({ where: { id, rotatedAt: null, revokedAt: null, idleExpiresAt: { gt: D(now) }, absoluteExpiresAt: { gt: D(now) } }, data: { rotatedAt: D(now) } });
      return r.count === 1;
    },
    async revokeFamily(familyId, reason, now) { await db.mobileSession.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: D(now), revokedReason: reason } }); },
    async revokeAllForUser(userId, reason, now) { await db.mobileSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: D(now), revokedReason: reason } }); },
  };
}
export function prismaChallengeStore(db: PrismaClient): ChallengeStore {
  return {
    async create(c) { await db.mobileMfaChallenge.create({ data: { ...c, expiresAt: D(c.expiresAt) } }); },
    async get(idHash) { const r = await db.mobileMfaChallenge.findUnique({ where: { idHash } }); return r ? ({ ...r, expiresAt: r.expiresAt.getTime() } as Challenge) : null; },
    async addAttempt(idHash, maxAttempts) { const changed = await db.mobileMfaChallenge.updateMany({ where: { idHash, attempts: { lt: maxAttempts } }, data: { attempts: { increment: 1 } } }); if (changed.count !== 1) return maxAttempts; const row = await db.mobileMfaChallenge.findUnique({ where: { idHash }, select: { attempts: true } }); return row?.attempts ?? maxAttempts; },
    async consume(idHash) { return (await db.mobileMfaChallenge.deleteMany({ where: { idHash } })).count === 1; },
  };
}
export function prismaDeviceStore(db: PrismaClient): DeviceStore {
  return {
    async upsert(d) {
      // Device IDs are installation-scoped but supplied by the client. Never let a
      // second account silently claim an existing device row. updateMany is scoped
      // by both id and userId; if no owned row exists, create must succeed or the
      // unique-id collision fails closed (including concurrent account collisions).
      await db.$transaction(async (tx) => {
        const owned = await tx.mobileDevice.updateMany({
          where: { id: d.id, userId: d.userId },
          data: { label: d.label, platform: d.platform, appVersion: d.appVersion, lastSeenAt: new Date(), revokedAt: null },
        });
        if (owned.count === 1) return;
        await tx.mobileDevice.create({ data: { ...d } });
      });
    },
  };
}
