import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { audit, getSession, writeAuditTx } from '@/lib/auth';
import { clientIp } from '@/lib/ratelimit';
import { rateLimitShared } from '@/lib/ratelimit-shared';
import { normalizeNationality, serviceAllowed } from '@/lib/portal-core';
import { approvedIdentityGate, REQUEST_VERIFICATION_CONSENT_VERSION, REQUEST_VERIFICATION_SESSION_TTL_MS } from '@/lib/request-verification-core';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({ serviceId: z.string().min(5).max(64), consent: z.literal(true) }).strict();
const error = (message: string, status: number, extra?: Record<string, unknown>) => NextResponse.json({ error: message, ...extra }, { status });

/** Create a citizen-owned verification session before a request exists; requestId is bound only at server finalization. */
export async function POST(req: NextRequest) {
  const user = await getSession();
  if (!user) return error('ابتدا وارد حساب شهروندی خود شوید.', 401);
  if (user.role !== 'CITIZEN') return error('این عملیات فقط برای حساب شهروندی مجاز است.', 403);

  const limit = await rateLimitShared(`request-verification-start:${user.id}:${clientIp(req)}`, 5, 10 * 60_000);
  if (!limit.ok) return NextResponse.json({ error: 'تعداد تلاش‌ها بیش از حد مجاز است. بعداً دوباره تلاش کنید.' }, { status: 429, headers: { 'retry-after': String(limit.retryAfter) } });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error('خدمت یا رضایت صریح برای احراز هویت معتبر نیست.', 400);

  const service = await db.service.findFirst({ where: { id: parsed.data.serviceId, active: true }, select: { id: true, code: true, audience: true } });
  if (!service) return error('خدمت انتخاب‌شده موجود نیست یا غیرفعال است.', 404);

  const profile = await db.applicantProfile.findUnique({ where: { userId: user.id }, select: { nationality: true } });
  const nationality = normalizeNationality(profile?.nationality);
  if (!nationality) return error('تابعیت تأییدشده در پروفایل موجود نیست.', 409, { code: 'NATIONALITY_REQUIRED' });
  if (!serviceAllowed(service.code, nationality, service.audience)) {
    await audit(user.id, 'REQUEST_VERIFICATION_BLOCKED_SERVICE', service.code);
    return error('این خدمت برای تابعیت ثبت‌شدهٔ شما در دسترس نیست.', 403);
  }

  const documents = await db.applicantIdentityDocument.findMany({
    where: { userId: user.id },
    select: { documentType: true, reviewStatus: true, scan: true },
  });
  const identityGate = approvedIdentityGate(nationality, documents);
  if (!identityGate.ok) {
    await audit(user.id, 'REQUEST_VERIFICATION_BLOCKED_IDENTITY', service.code);
    return error('برای ادامه، مدرک هویتی لازم باید توسط کارمند تأیید شده باشد.', 409, {
      code: 'APPROVED_IDENTITY_DOCUMENT_REQUIRED',
      missing: identityGate.missing,
    });
  }

  const now = new Date();
  const session = await db.$transaction(async tx => {
    const created = await tx.verificationSession.create({
      data: {
        userId: user.id,
        serviceId: service.id,
        status: 'STARTED',
        consentAt: now,
        consentVersion: REQUEST_VERIFICATION_CONSENT_VERSION,
        expiresAt: new Date(now.getTime() + REQUEST_VERIFICATION_SESSION_TTL_MS),
      },
      select: { id: true, status: true, expiresAt: true },
    });
    await writeAuditTx(tx, user.id, 'REQUEST_VERIFICATION_SESSION_CREATED', created.id, `service=${service.code}`);
    return created;
  });

  return NextResponse.json({
    sessionId: session.id,
    status: session.status,
    expiresAt: session.expiresAt.toISOString(),
  }, { status: 201, headers: { 'Cache-Control': 'private, no-store' } });
}
