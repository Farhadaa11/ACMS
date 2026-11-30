// شمارندهٔ مشترک rate limit مبتنی بر دیتابیس برای مسیرهای حساس.
// تمام تغییرات شمارنده با updateMany شرطی انجام می‌شوند تا درخواست‌های هم‌زمان
// نتوانند با upsert مقدار شمارنده را به ۱ بازنویسی و محدودیت را دور بزنند.
import { Prisma } from '@prisma/client';
import { db } from './db';
import { rateLimit } from './ratelimit';
import { verdict } from './ratelimit-core';

type LimitResult = { ok: boolean; retryAfter: number };

function isUniqueConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

async function readResult(key: string, max: number, now: Date, fallback: LimitResult): Promise<LimitResult> {
  const row = await db.rateBucket.findUnique({ where: { key } });
  return row ? verdict(row.count, max, row.resetAt, now) : fallback;
}

export async function rateLimitShared(
  key: string,
  max: number,
  windowMs: number,
): Promise<LimitResult> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);

  try {
    // مسیر معمول: افزایش اتمیک فقط وقتی پنجره هنوز فعال است.
    const active = await db.rateBucket.updateMany({
      where: { key, resetAt: { gt: now } },
      data: { count: { increment: 1 } },
    });
    if (active.count > 0) {
      const fallback = { ok: false, retryAfter: Math.max(1, Math.ceil(windowMs / 1000)) };
      return readResult(key, max, now, fallback);
    }

    // پنجرهٔ منقضی را فقط یک درخواست برنده reset می‌کند؛ درخواست‌های دیگر
    // پس از آن در مسیر افزایش اتمیک بالا قرار می‌گیرند.
    const expired = await db.rateBucket.updateMany({
      where: { key, resetAt: { lte: now } },
      data: { count: 1, resetAt },
    });
    if (expired.count > 0) return verdict(1, max, resetAt, now);

    // ردیف وجود ندارد. در رقابت درج، فقط یک درخواست ایجاد می‌کند و بقیه
    // پس از برخورد کلید یکتا، شمارندهٔ ایجادشده را به‌صورت اتمیک افزایش می‌دهند.
    try {
      await db.rateBucket.create({ data: { key, count: 1, resetAt } });
      return verdict(1, max, resetAt, now);
    } catch (error) {
      if (!isUniqueConflict(error)) throw error;
    }

    const raced = await db.rateBucket.updateMany({
      where: { key, resetAt: { gt: now } },
      data: { count: { increment: 1 } },
    });
    if (raced.count > 0) {
      const fallback = { ok: false, retryAfter: Math.max(1, Math.ceil(windowMs / 1000)) };
      return readResult(key, max, now, fallback);
    }

    // پنجره ممکن است دقیقاً در فاصلهٔ رقابت منقضی شده باشد؛ یک بار دیگر
    // reset شرطی انجام می‌شود تا شمارندهٔ کهنه باقی نماند.
    const retriedReset = await db.rateBucket.updateMany({
      where: { key, resetAt: { lte: now } },
      data: { count: 1, resetAt },
    });
    if (retriedReset.count > 0) return verdict(1, max, resetAt, now);

    return rateLimit(key, max, windowMs);
  } catch (error) {
    console.error('[ratelimit-shared]', error instanceof Error ? error.message : error);
    // رفتار سازگار با نسخهٔ قبلی: در قطعی DB محدودسازی محلی ادامه می‌یابد.
    return rateLimit(key, max, windowMs);
  }
}
