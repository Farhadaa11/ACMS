import {NextRequest, NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {actor, forbidden, badInput} from '@/lib/guard';
import {accessibleRequest} from '@/lib/access';
import {
  canDecide, canDecideAs, canRevoke, clampMinutes, clampViews, normalizeText, MAX_TEXT_LENGTH,
} from '@/lib/doc-access-core';

export const dynamic = 'force-dynamic';

const schema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('APPROVE'),
    minutes: z.number().optional(),
    maxViews: z.number().optional(),
    allowDownload: z.boolean().default(false),
    note: z.string().max(MAX_TEXT_LENGTH).optional(),
  }),
  z.object({decision: z.literal('DENY'), note: z.string().min(5).max(MAX_TEXT_LENGTH)}),
  z.object({decision: z.literal('REVOKE'), note: z.string().max(MAX_TEXT_LENGTH).optional()}),
]);
const NOT_FOUND = NextResponse.json({error: 'یافت نشد.'}, {status: 404});

/** تصمیم‌گیری روی درخواست: تأیید/رد توسط مدیر مجازِ همان پرونده (نه خود درخواست‌کننده)؛ لغو توسط درخواست‌کننده یا مدیر. */
export async function PATCH(req: NextRequest, {params}: {params: Promise<{id: string}>}) {
  const a = await actor();
  if (!a) return forbidden();
  const {id} = await params;
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success) return badInput();

  const grant = await db.documentAccessGrant.findUnique({where: {id}, include: {document: {select: {requestId: true}}}});
  if (!grant) return NOT_FOUND;

  const now = new Date();
  const hasApprove = a.permissions.includes('case.approve');
  const session = {id: a.id, username: a.username, fullName: '', role: a.role};
  // دامنهٔ پرونده (شعبه/بخش) با همان منطق مرکزی بررسی می‌شود؛ بیرون از دامنه حتی وجود درخواست فاش نمی‌شود.
  const inScope = hasApprove ? !!(await accessibleRequest(session, grant.document.requestId)) : false;
  const isRequester = grant.requesterId === a.id;

  if (p.data.decision === 'REVOKE') {
    if (!(isRequester || (inScope && canDecideAs(a, grant.requesterId, hasApprove) ) || a.role === 'SUPER_ADMIN')) return NOT_FOUND;
    if (!canRevoke(grant, now)) return NextResponse.json({error: 'این درخواست قابل لغو نیست.'}, {status: 409});
    const r = await db.$transaction(async (tx) => {
      const u = await tx.documentAccessGrant.updateMany({
        where: {id, status: {in: ['PENDING', 'APPROVED']}},
        data: {status: 'REVOKED', decisionNote: normalizeText(p.data.note ?? '', MAX_TEXT_LENGTH) || null, decidedAt: now},
      });
      if (u.count === 1) await writeAuditTx(tx, a.id, 'DOC_ACCESS_REVOKED', `${grant.ticketId}:${grant.documentId}`);
      return u;
    });
    return r.count === 1 ? NextResponse.json({ok: true}) : NextResponse.json({error: 'هم‌زمان تغییر کرده است.'}, {status: 409});
  }

  // تأیید/رد
  if (!inScope) return NOT_FOUND;
  if (!canDecideAs(a, grant.requesterId, hasApprove)) return forbidden();
  if (!canDecide(grant, now)) return NextResponse.json({error: 'این درخواست دیگر قابل تصمیم‌گیری نیست.'}, {status: 409});

  const approve = p.data.decision === 'APPROVE';
  const data = approve
    ? {
        status: 'APPROVED', approverId: a.id, decidedAt: now,
        expiresAt: new Date(now.getTime() + clampMinutes((p.data as any).minutes) * 60_000),
        maxViews: clampViews((p.data as any).maxViews),
        allowDownload: (p.data as any).allowDownload === true,
        decisionNote: normalizeText((p.data as any).note ?? '', MAX_TEXT_LENGTH) || null,
      }
    : {status: 'DENIED', approverId: a.id, decidedAt: now, decisionNote: normalizeText((p.data as any).note, MAX_TEXT_LENGTH)};

  const r = await db.$transaction(async (tx) => {
    // شرط status=PENDING: دو مدیر هم‌زمان نمی‌توانند هر دو تصمیم بگیرند.
    const u = await tx.documentAccessGrant.updateMany({where: {id, status: 'PENDING'}, data});
    if (u.count === 1) {
      await writeAuditTx(tx, a.id, approve ? 'DOC_ACCESS_APPROVED' : 'DOC_ACCESS_DENIED', `${grant.ticketId}:${grant.documentId}`,
        approve ? `minutes=${clampMinutes((p.data as any).minutes)};views=${(data as any).maxViews};download=${(data as any).allowDownload}` : undefined);
    }
    return u;
  });
  return r.count === 1 ? NextResponse.json({ok: true}) : NextResponse.json({error: 'هم‌زمان تغییر کرده است.'}, {status: 409});
}
