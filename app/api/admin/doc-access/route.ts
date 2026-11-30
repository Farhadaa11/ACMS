import {NextRequest, NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {actor, requirePerm, forbidden, badInput, tooMany} from '@/lib/guard';
import {requestScope} from '@/lib/access';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {
  reasonOk, normalizeText, grantRequestError, grantState, REQUESTS_PER_HOUR, MAX_TEXT_LENGTH,
} from '@/lib/doc-access-core';

export const dynamic = 'force-dynamic';

const schema = z.object({
  ticketId: z.string().min(1).max(64),
  documentId: z.string().min(1).max(64),
  reason: z.string().min(1).max(MAX_TEXT_LENGTH),
});

const view = (g: any, now: Date) => ({
  id: g.id, ticketId: g.ticketId, documentId: g.documentId, requesterId: g.requesterId, reason: g.reason,
  state: grantState(g, now), expiresAt: g.expiresAt, maxViews: g.maxViews, viewCount: g.viewCount,
  allowDownload: g.allowDownload, createdAt: g.createdAt,
  document: g.document ? {originalName: g.document.originalName, category: g.document.category} : undefined,
});
const SELECT = {document: {select: {originalName: true, category: true}}} as const;

/**
 * GET: «درخواست‌های من» (کارمند فنی) و «در انتظار تصمیم من» (تأییدکننده، فقط در دامنهٔ پروندهٔ خودش).
 * نام ذخیره‌شدهٔ فایل و محتوای آن هرگز در این فهرست نمی‌آید.
 */
export async function GET() {
  const a = await actor();
  if (!a) return forbidden();
  const now = new Date();
  const mine = a.permissions.includes('ticket.manage')
    ? await db.documentAccessGrant.findMany({where: {requesterId: a.id}, orderBy: {createdAt: 'desc'}, take: 50, include: SELECT})
    : [];
  let pending: any[] = [];
  if (a.permissions.includes('case.approve')) {
    const sc = await requestScope({id: a.id, username: a.username, fullName: '', role: a.role});
    if (sc) {
      pending = await db.documentAccessGrant.findMany({
        where: {status: 'PENDING', requesterId: {not: a.id}, document: {request: sc.where}},
        orderBy: {createdAt: 'asc'}, take: 50, include: SELECT,
      });
    }
  }
  return NextResponse.json({mine: mine.map((g) => view(g, now)), pending: pending.map((g) => view(g, now))});
}

/** درخواست دسترسی موقت به یک مدرک: ثبت می‌شود و تا تأیید یک مدیر مجاز، هیچ‌چیزی قابل مشاهده نیست. */
export async function POST(req: NextRequest) {
  const a = await requirePerm('ticket.manage');
  if (!a) return forbidden();
  const rl = await rateLimitShared('docaccess-req:' + a.id, REQUESTS_PER_HOUR, 60 * 60_000);
  if (!rl.ok) return tooMany(rl.retryAfter);
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success) return badInput();
  if (!reasonOk(p.data.reason)) return badInput('دلیل درخواست باید حداقل ۲۰ نویسه و مشخص باشد.');

  const [ticket, doc] = await Promise.all([
    db.supportTicket.findUnique({where: {id: p.data.ticketId}, select: {id: true, status: true, requestId: true}}),
    db.document.findUnique({where: {id: p.data.documentId}, select: {id: true, requestId: true}}),
  ]);
  // پاسخ یکسان برای «نبود» و «تعلق‌نداشتن» تا وجود مدارک پرونده‌های دیگر لو نرود.
  if (!ticket || !doc) return badInput('تیکت یا مدرک معتبر نیست.');
  const bad = grantRequestError(ticket, doc);
  if (bad) return badInput(bad);

  const now = new Date();
  const open = await db.documentAccessGrant.findMany({where: {requesterId: a.id, documentId: doc.id, status: {in: ['PENDING', 'APPROVED']}}});
  if (open.some((g) => ['PENDING', 'ACTIVE'].includes(grantState(g, now)))) {
    return NextResponse.json({error: 'برای این مدرک درخواست یا دسترسی فعال دارید.'}, {status: 409});
  }

  const grant = await db.$transaction(async (tx) => {
    const g = await tx.documentAccessGrant.create({
      data: {ticketId: ticket.id, documentId: doc.id, requesterId: a.id, reason: normalizeText(p.data.reason)},
      select: {id: true},
    });
    await writeAuditTx(tx, a.id, 'DOC_ACCESS_REQUESTED', `${ticket.id}:${doc.id}`, normalizeText(p.data.reason, 300));
    return g;
  });
  return NextResponse.json({ok: true, id: grant.id}, {status: 201});
}
