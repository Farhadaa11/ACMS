// ثبت اتمیک ورود ناموفق. نسخهٔ قبلی «خواندن ← محاسبه ← نوشتن» بود و در درخواست‌های موازی شمارش کمتر ثبت می‌کرد
// (دو درخواست هم‌زمان هر دو failedLogins=N را می‌خواندند و N+1 می‌نوشتند)، پس قفل حساب را می‌شد با موازی‌سازی عقب انداخت.
// اینجا افزایش در خود دیتابیس انجام می‌شود (UPDATE ... SET failedLogins = failedLogins + 1) و قفل بر پایهٔ مقدار بازگشتی تعیین می‌شود.
import {LOCK_MS, MAX_FAILED_LOGINS} from './login-policy';

import type {PrismaClient} from '@prisma/client';

// Generated Prisma delegate type supports both the root client and transaction client.
type Tx = Pick<PrismaClient, 'user'>;

export async function recordLoginFailure(db: Tx, userId: string, now = new Date()): Promise<{failedLogins: number; locked: boolean}> {
  // قفل منقضی‌شده: شمارش از صفر (idempotent؛ اگر درخواست موازی قبلاً ریست کرده باشد count=0 است و مشکلی نیست).
  await db.user.updateMany({where: {id: userId, lockedUntil: {lte: now}}, data: {failedLogins: 0, lockedUntil: null}});
  const row = await db.user.update({where: {id: userId}, data: {failedLogins: {increment: 1}}, select: {failedLogins: true}});
  if (row.failedLogins >= MAX_FAILED_LOGINS) {
    await db.user.update({where: {id: userId}, data: {lockedUntil: new Date(now.getTime() + LOCK_MS)}, select: {failedLogins: true}});
    return {failedLogins: row.failedLogins, locked: true};
  }
  return {failedLogins: row.failedLogins, locked: false};
}
