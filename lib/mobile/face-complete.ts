// تکمیل احراز هویت چهره برای ورود موبایل. پس از تکمیل تمام مراحل چالش چهره (FACE ← YAW ← PITCH)،
// نتیجه-runFinal را بررسی می‌کند و در صورت ACCEPT توکن‌های موبایل صادر می‌شود.
// هیچ توکنی بدون تأیید قطعی چهره صادر نمی‌شود.
import { db } from '@/lib/db';
import { audit } from '@/lib/auth';
import { runFinal, STAGES } from '@/lib/face/challenge-session';
import { prismaStore, ctxFor, saveEvidence } from '@/lib/face/session-store';
import { loadTemplate, loadGallery } from '@/lib/face/store';
import { friendly } from '@/lib/face/http';
import type { LoginDeps, Out } from './login-core';
import type { Req } from './login-core';

const bad = (code: string, http = 409, soft = true, retry = true): Out => ({
  http,
  body: { error: 'چالش نامعتبر، منقضی یا در حال پردازش است؛ دوباره شروع کنید.', code, soft, retry },
});

const failToOut = (f: any): Out => {
  const status = f.locked ? 423 : f.code === 'INVALID_OR_BUSY' ? 409 : f.soft ? 422 : 401;
  return {
    http: status,
    body: { error: friendly(f.code), code: f.code, soft: f.soft, retry: f.retry, remaining: f.remaining, session: f.session },
  };
};

export async function handleFaceComplete(d: LoginDeps, r: Req): Promise<Out> {
  const b = r.body as Record<string, unknown>;
  if (!b || typeof b.challengeId !== 'string' || b.challengeId.length === 0 || b.challengeId.length > 64) {
    return bad('BAD_CHALLENGE_ID', 400);
  }

  const row = await prismaStore.get(b.challengeId);
  if (!row || row.purpose !== 'LOGIN' || !row.userId || row.consumedAt || row.stage !== STAGES.length) {
    return bad('INVALID_OR_BUSY', 409);
  }

  const now = new Date();
  if (row.expiresAt.getTime() <= now.getTime()) {
    return bad('CHALLENGE_EXPIRED', 409);
  }

  const user = await db.user.findUnique({ where: { id: row.userId } });
  if (!user || !user.active || (user.lockedUntil && user.lockedUntil.getTime() > now.getTime())) {
    return bad('USER_INACTIVE_OR_LOCKED', 403);
  }

  const template = await loadTemplate(user.id);
  if (!template) {
    return bad('NO_TEMPLATE', 403);
  }

  const result = await runFinal(prismaStore, row.id, ctxFor(template, (await loadGallery(user.id)).map((e) => e.d)));

  if (!result.ok) {
    await audit(user.id, 'MOBILE_FACE_FAILED', undefined, result.code).catch(() => undefined);
    return failToOut(result);
  }

  if (result.outcome === 'REVIEW') {
    await audit(user.id, 'MOBILE_FACE_REVIEW', undefined, `risk=${result.risk.toFixed(2)}`).catch(() => undefined);
    // بدون ذخیرهٔ شواهد، صف بررسی کارمند فاقد reviewId قابل‌تصمیم می‌ماند (هم‌مسیر وب).
    await saveEvidence(result.row, result.report, { userId: user.id });
    await db.user.update({
      where: { id: user.id },
      data: { faceReviewStatus: 'PENDING', faceReviewAt: new Date(), faceReviewReason: 'REVIEW' },
    });
    return {
      http: 200,
      body: { ok: true, review: true, role: user.role },
    };
  }

  // ACCEPT: استخراج deviceId از progress چالش و صدور نشست موبایل
  let deviceId: string | null = null;
  try {
    const prog = JSON.parse(row.progress ?? '{}');
    if (prog && typeof prog.deviceId === 'string') deviceId = prog.deviceId;
  } catch {
    deviceId = null;
  }
  if (!deviceId) {
    await audit(user.id, 'MOBILE_FACE_NO_DEVICE', undefined, 'missing-device-id').catch(() => undefined);
    return bad('MISSING_DEVICE', 500);
  }

  await d.audit('MOBILE_LOGIN_FACE_OK', { userId: user.id, requestId: r.requestId, ipHash: d.hashKey(r.ip) });
  const tokens = await d.sessions.create({ userId: user.id, deviceId, ipHash: d.hashKey(r.ip), userAgent: r.userAgent });
  return {
    http: 200,
    body: { ...tokens, requestId: r.requestId },
  };
}
