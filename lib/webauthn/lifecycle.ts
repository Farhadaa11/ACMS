import { db } from "@/lib/db";
import bcrypt from "bcryptjs";

export async function countUsableFactors(userId: string): Promise<number> {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true, active: true, emailVerifiedAt: true, phoneVerifiedAt: true, mfaEnabledAt: true, lockedUntil: true },
  });
  if (!u || !u.active) return 0;
  const now = new Date();
  if (u.lockedUntil && u.lockedUntil > now) return 0;
  let n = 0;
  if (u.passwordHash && u.passwordHash.length > 0) n++;
  if (u.emailVerifiedAt || u.phoneVerifiedAt) n++;
  if (u.mfaEnabledAt) n++;
  const face = await db.faceProfile.findUnique({ where: { userId }, select: { id: true } });
  if (face) n++;
  const passkeys = await db.webAuthnCredential.count({ where: { userId, revokedAt: null } });
  if (passkeys > 0) n++;
  return n;
}

export async function canRemovePasskey(userId: string): Promise<boolean> {
  const factors = await countUsableFactors(userId);
  const passkeys = await db.webAuthnCredential.count({ where: { userId, revokedAt: null } });
  if (passkeys <= 1 && factors <= 1) return false;
  return true;
}

export async function removePasskey(userId: string, credentialId: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const cred = await tx.webAuthnCredential.findUnique({ where: { credentialID: credentialId } });
    if (!cred || cred.userId !== userId || cred.revokedAt) return false;
    // recompute usable factors inside transaction
    const u = await tx.user.findUnique({ where: { id: userId }, select: { passwordHash: true, active: true, emailVerifiedAt: true, phoneVerifiedAt: true, mfaEnabledAt: true, lockedUntil: true } });
    if (!u || !u.active) return false;
    const now = new Date();
    if (u.lockedUntil && u.lockedUntil > now) return false;
    let factors = 0;
    if (u.passwordHash) factors++;
    if (u.emailVerifiedAt || u.phoneVerifiedAt) factors++;
    if (u.mfaEnabledAt) factors++;
    const face = await tx.faceProfile.findUnique({ where: { userId }, select: { id: true } });
    if (face) factors++;
    const passkeys = await tx.webAuthnCredential.count({ where: { userId, revokedAt: null } });
    if (passkeys > 0) factors++;
    if (passkeys <= 1 && factors <= 1) return false;
    const res = await tx.webAuthnCredential.updateMany({ where: { id: cred.id, revokedAt: null }, data: { revokedAt: now, revokedReason: "USER_REMOVED" } });
    return res.count === 1;
  });
}
