import {NextRequest, NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {requirePerm, forbidden, badInput} from '@/lib/guard';
import {effectivePermissions} from '@/lib/rbac-core';
import {
  TICKET_STATUSES, canTransitionTicket, resolutionRequired, MIN_RESOLUTION_LENGTH, normalizeText,
} from '@/lib/doc-access-core';

export const dynamic = 'force-dynamic';

const schema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  assigneeId: z.string().min(1).max(64).optional(),
  resolution: z.string().max(2000).optional(),
});

/** تغییر وضعیت/ارجاع/ثبت نتیجهٔ تیکت. با حل یا بستن تیکت، دسترسی‌های موقت باز آن همان لحظه لغو می‌شود. */
export async function PATCH(req: NextRequest, {params}: {params: Promise<{id: string}>}) {
  const a = await requirePerm('ticket.manage');
  if (!a) return forbidden();
  const {id} = await params;
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success || (!p.data.status && !p.data.assigneeId)) return badInput();

  const ticket = await db.supportTicket.findUnique({where: {id}});
  if (!ticket) return NextResponse.json({error: 'یافت نشد.'}, {status: 404});

  const data: Record<string, unknown> = {};
  if (p.data.status) {
    if (!canTransitionTicket(ticket.status, p.data.status)) return badInput('این تغییر وضعیت مجاز نیست.');
    const resolution = normalizeText(p.data.resolution ?? ticket.resolution ?? '', 2000);
    if (resolutionRequired(p.data.status) && resolution.length < MIN_RESOLUTION_LENGTH) {
      return badInput(`برای حل‌شدن تیکت، نتیجهٔ رفع مشکل (حداقل ${MIN_RESOLUTION_LENGTH} نویسه) الزامی است.`);
    }
    data.status = p.data.status;
    if (resolution) data.resolution = resolution;
    if (p.data.status === 'RESOLVED') data.resolvedAt = new Date();
  }
  if (p.data.assigneeId) {
    const t = await db.user.findUnique({where: {id: p.data.assigneeId}, select: {role: true, permissions: true, active: true}});
    if (!t?.active || !effectivePermissions(t.role, t.permissions).includes('ticket.manage')) return badInput('ارجاع‌گیرنده معتبر نیست.');
    data.assigneeId = p.data.assigneeId;
  }

  const closing = data.status === 'RESOLVED' || data.status === 'CLOSED';
  const changed = await db.$transaction(async (tx) => {
    // کنترل نسخه: هم وضعیت و هم updatedAt باید با snapshot خوانده‌شده برابر باشند؛
    // بنابراین حتی دو تغییر هم‌زمانِ صرفاً assignee نیز یکدیگر را بی‌صدا بازنویسی نمی‌کنند.
    const r = await tx.supportTicket.updateMany({where: {id, status: ticket.status, updatedAt: ticket.updatedAt}, data});
    if (r.count !== 1) return false;
    await writeAuditTx(tx, a.id, 'TICKET_UPDATED', id, JSON.stringify({from: ticket.status, to: data.status ?? null, assignee: data.assigneeId ?? null}));
    if (closing) {
      const revoked = await tx.documentAccessGrant.updateMany({
        where: {ticketId: id, status: {in: ['PENDING', 'APPROVED']}},
        data: {status: 'REVOKED', decisionNote: 'TICKET_CLOSED', decidedAt: new Date()},
      });
      if (revoked.count) await writeAuditTx(tx, a.id, 'DOC_ACCESS_REVOKED', id, `by=ticket-close;count=${revoked.count}`);
    }
    return true;
  });
  if (!changed) return NextResponse.json({error: 'تیکت هم‌زمان تغییر کرده است. صفحه را تازه‌سازی کنید.'}, {status: 409});
  return NextResponse.json({ok: true});
}
