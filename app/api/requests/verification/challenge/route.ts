import { randomBytes, randomInt } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getSession, writeAuditTx } from '@/lib/auth';
import { clientIp } from '@/lib/ratelimit';
import { rateLimitShared } from '@/lib/ratelimit-shared';
import { hashChallengeToken, hashVoiceChallenge, REQUEST_VERIFICATION_CHALLENGE_TTL_MS } from '@/lib/request-verification-core';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({ sessionId: z.string().min(5).max(64), kind: z.enum(['FACE', 'VOICE']) }).strict();
const FACE_PROMPTS = ['TURN_HEAD_LEFT', 'TURN_HEAD_RIGHT', 'BLINK'] as const;
const error = (message: string, status: number, code?: string) => NextResponse.json({ error: message, ...(code ? { code } : {}) }, { status });

/** Issue a one-time challenge. No upload or client-reported verification result is accepted in B1. */
export async function POST(req: NextRequest) {
  const user = await getSession();
  if (!user) return error('ابتدا وارد حساب شهروندی خود شوید.', 401);
  if (user.role !== 'CITIZEN') return error('این عملیات فقط برای حساب شهروندی مجاز است.', 403);

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error('شناسهٔ نشست یا نوع چالش معتبر نیست.', 400);

  const limit = await rateLimitShared(`request-verification-challenge:${user.id}:${clientIp(req)}`, 12, 10 * 60_000);
  if (!limit.ok) return NextResponse.json({ error: 'تعداد تلاش‌ها بیش از حد مجاز است. بعداً دوباره تلاش کنید.' }, { status: 429, headers: { 'retry-after': String(limit.retryAfter) } });

  const session = await db.verificationSession.findFirst({
    where: { id: parsed.data.sessionId, userId: user.id },
    select: { id: true, status: true, challengeVersion: true, expiresAt: true, consumedAt: true },
  });
  if (!session) return error('نشست احراز هویت یافت نشد.', 404);
  const now = new Date();
  if (session.consumedAt || session.expiresAt <= now || !['STARTED', 'IN_PROGRESS'].includes(session.status)) {
    return error('نشست احراز هویت منقضی یا بسته شده است.', 409, 'VERIFICATION_SESSION_CLOSED');
  }

  const challengeToken = randomBytes(32).toString('base64url');
  const phrase = parsed.data.kind === 'VOICE' ? randomInt(0, 1_000_000).toString().padStart(6, '0') : null;
  const challengeHash = phrase
    ? hashVoiceChallenge(challengeToken, phrase)
    : hashChallengeToken(challengeToken);
  const prompt = parsed.data.kind === 'FACE' ? FACE_PROMPTS[randomInt(0, FACE_PROMPTS.length)] : 'READ_CODE';
  const expiresAt = new Date(Math.min(now.getTime() + REQUEST_VERIFICATION_CHALLENGE_TTL_MS, session.expiresAt.getTime()));

  const issued = await db.$transaction(async tx => {
    const claimed = await tx.verificationSession.updateMany({
      where: {
        id: session.id,
        userId: user.id,
        status: { in: ['STARTED', 'IN_PROGRESS'] },
        consumedAt: null,
        expiresAt: { gt: now },
        challengeVersion: session.challengeVersion,
      },
      data: { status: 'IN_PROGRESS', challengeVersion: { increment: 1 } },
    });
    if (claimed.count !== 1) return null;

    if (parsed.data.kind === 'FACE') {
      await tx.faceCheck.updateMany({
        where: { sessionId: session.id, userId: user.id, status: 'PENDING', consumedAt: null, expiresAt: { gt: now } },
        data: { status: 'SUPERSEDED', consumedAt: now },
      });
      const check = await tx.faceCheck.create({
        data: { sessionId: session.id, userId: user.id, challengeHash, prompt, expiresAt },
        select: { id: true, expiresAt: true },
      });
      await writeAuditTx(tx, user.id, 'REQUEST_VERIFICATION_FACE_CHALLENGE_ISSUED', session.id, `check=${check.id}`);
      return { checkId: check.id, expiresAt: check.expiresAt };
    }

    await tx.voiceCheck.updateMany({
      where: { sessionId: session.id, userId: user.id, status: 'PENDING', consumedAt: null, expiresAt: { gt: now } },
      data: { status: 'SUPERSEDED', consumedAt: now },
    });
    const check = await tx.voiceCheck.create({
      data: { sessionId: session.id, userId: user.id, challengeHash, prompt, expiresAt },
      select: { id: true, expiresAt: true },
    });
    await writeAuditTx(tx, user.id, 'REQUEST_VERIFICATION_VOICE_CHALLENGE_ISSUED', session.id, `check=${check.id}`);
    return { checkId: check.id, expiresAt: check.expiresAt };
  });

  if (!issued) return error('نشست هم‌زمان تغییر کرده است؛ چالش تازه درخواست کنید.', 409, 'VERIFICATION_SESSION_CONFLICT');
  return NextResponse.json({
    checkId: issued.checkId,
    kind: parsed.data.kind,
    prompt,
    ...(phrase ? { phrase } : {}),
    challengeToken,
    expiresAt: issued.expiresAt.toISOString(),
  }, { status: 201, headers: { 'Cache-Control': 'private, no-store' } });
}
