import { NextRequest, NextResponse } from 'next/server';

import { db } from '@/lib/db';
import { audit } from '@/lib/auth';
import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
import { finishLogin } from '@/lib/otp-login';
import { homeOf } from '@/lib/login-flow';
import { attachSnapshotToOpenRequests } from '@/lib/face/snapshot-store';

import { runFinal } from '@/lib/face/challenge-session';
import {
  prismaStore,
  ctxFor,
  saveEvidence,
} from '@/lib/face/session-store';
import { loadTemplate, loadGallery, adaptGallery } from '@/lib/face/store';
import { canDeferRole } from '@/lib/face-review-core';
import {
  failResponse,
  readJson,
  REVIEW_MSG,
} from '@/lib/face/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const INVALID_CHALLENGE_MESSAGE =
  'چالش نامعتبر، منقضی یا در حال پردازش است؛ دوباره شروع کنید.';

function invalidChallenge(
  message = INVALID_CHALLENGE_MESSAGE,
  status = 409,
) {
  return NextResponse.json(
    {
      ok: false,
      error: message,
      code: 'INVALID_OR_BUSY',
      retry: false,
    },
    { status },
  );
}

/**
 * تأیید نهایی ورود با چهره
 *
 * نکات امنیتی:
 * - شناسه کاربر فقط از چالش ذخیره‌شده در سرور خوانده می‌شود.
 * - هیچ نتیجه یا امتیاز ارسالی مرورگر مبنای تصمیم نهایی نیست.
 * - نشست فقط در صورت ACCEPT ساخته می‌شود.
 * - نتیجه REVIEW به بررسی انسانی ارجاع می‌شود و اجازه ورود نمی‌دهد.
 * - چالش منقضی، مصرف‌شده یا متعلق به هدف دیگر پذیرفته نمی‌شود.
 */
export async function POST(request: NextRequest) {
  try {
    const ip = clientIp(request);
    const limit = await rateLimitShared(`face-verify:${ip}`, 30, 10 * 60_000);

    if (!limit.ok) {
      return invalidChallenge(
        'تعداد تلاش‌ها بیش از حد مجاز است. بعداً دوباره تلاش کنید.',
        429,
      );
    }

    const body = await readJson(request, 10_000);

    if (
      !body ||
      typeof body.challengeId !== 'string' ||
      body.challengeId.length === 0 ||
      body.challengeId.length > 64
    ) {
      return invalidChallenge();
    }

    const challenge = await prismaStore.get(body.challengeId);
    const now = new Date();

    if (
      !challenge ||
      challenge.purpose !== 'LOGIN' ||
      !challenge.userId ||
      challenge.consumedAt ||
      challenge.expiresAt.getTime() <= now.getTime()
    ) {
      return invalidChallenge();
    }

    const user = await db.user.findUnique({
      where: { id: challenge.userId },
    });

    if (
      !user ||
      !user.active ||
      (user.lockedUntil && user.lockedUntil.getTime() > now.getTime())
    ) {
      return invalidChallenge(
        'حساب کاربری در دسترس نیست یا موقتاً قفل شده است.',
        403,
      );
    }

    const template = await loadTemplate(user.id);

    if (!template) {
      return invalidChallenge(
        'الگوی ثبت‌شده چهره برای این حساب پیدا نشد. با روش دیگری وارد شوید.',
        403,
      );
    }

    // runFinal شواهد ذخیره‌شده در سرور را ارزیابی و چالش را اتمی مصرف می‌کند.
    const result = await runFinal(
      prismaStore,
      challenge.id,
      ctxFor(template, (await loadGallery(user.id)).map((e) => e.d)),
    );

    if (!result.ok) {
      await audit(
        user.id,
        'FACE_FAILED',
        undefined,
        result.code,
      ).catch(() => undefined);

      if (result.locked) {
        await db.user.update({
          where: { id: user.id },
          data: {
            lockedUntil: new Date(Date.now() + 15 * 60_000),
          },
        });
      }

      return failResponse(result);
    }

    // گزارش خلاصه رمزنگاری‌شده ذخیره می‌شود؛ داده خام بیومتریک در گزارش نگهداری نمی‌شود.
    await saveEvidence(result.row, result.report, {
      userId: user.id,
    });

    if (result.outcome === 'REVIEW') {
      await audit(
        user.id,
        'FACE_REVIEW',
        undefined,
        `risk=${result.risk.toFixed(2)} ${result.report.warnings.join(',')}`,
      ).catch(() => undefined);

      // شهروند: به‌جای انسداد کامل، وارد می‌شود و درخواست‌هایش «مشکوک / در حال بررسی» علامت می‌خورد تا کارمند هویت را تأیید کند.
      // کارکنان همچنان بدون ورود به بررسی انسانی ارجاع می‌شوند.
      if (canDeferRole(user.role)) {
        await db.user.update({
          where: { id: user.id },
          data: { faceReviewStatus: 'PENDING', faceReviewAt: new Date(), faceReviewReason: 'REVIEW' },
        });
        await finishLogin(user, `${challenge.method?.trim() || 'PASSWORD'}_FACE_REVIEW`);
        // عکس زندهٔ این تأیید (برای بررسی انسانی) به پرونده‌های باز شهروند ضمیمه می‌شود.
        if (user.role === 'CITIZEN') await attachSnapshotToOpenRequests(user.id, challenge.id);
        return NextResponse.json({
          ok: true,
          review: true,
          role: user.role,
          redirect: await homeOf(user),
        });
      }

      return NextResponse.json(
        {
          ok: false,
          error: REVIEW_MSG,
          review: true,
          retry: false,
        },
        { status: 403 },
      );
    }

    // method از رکورد FaceChallenge می‌آید؛ مقدار پیش‌فرض برای چالش‌های قدیمی.
    const loginMethod =
      typeof challenge.method === 'string' && challenge.method.trim()
        ? challenge.method.trim()
        : 'PASSWORD';

    if (user.faceReviewStatus) {
      await db.user.update({ where: { id: user.id }, data: { faceReviewStatus: null, faceReviewReason: null } });
    }
    await finishLogin(user, `${loginMethod}_FACE`);
    if (user.role === 'CITIZEN') await attachSnapshotToOpenRequests(user.id, challenge.id);

    // ظاهر تازهٔ کاربر (ریش، وزن، سن...) پس از ورودِ کاملاً مطمئن به گالری الگوها اضافه می‌شود؛ شکست آن ورود را مختل نمی‌کند.
    if (result.adapt) {
      await adaptGallery(user.id, result.adapt)
        .then((a) => audit(user.id, 'FACE_GALLERY', undefined, a))
        .catch(() => undefined);
    }

    await audit(
      user.id,
      'FACE_OK',
      undefined,
      `median=${result.report.match?.median?.toFixed(3) ?? 'n/a'}`,
    ).catch(() => undefined);

    return NextResponse.json({
      ok: true,
      role: user.role,
      redirect: await homeOf(user),
    });
  } catch (error) {
    // جزئیات داخلی خطا به کاربر یا پاسخ API افشا نمی‌شود.
    console.error('[face/verify] unexpected error:', error);

    return NextResponse.json(
      {
        ok: false,
        error: 'در تأیید هویت خطای داخلی رخ داد. دوباره تلاش کنید.',
        code: 'FACE_VERIFY_INTERNAL',
        retry: true,
      },
      { status: 500 },
    );
  }
}
