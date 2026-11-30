import {NextRequest, NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {requirePerm, forbidden, badInput, tooMany} from '@/lib/guard';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {TICKET_PRIORITIES, normalizeText} from '@/lib/doc-access-core';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  subject: z.string().min(5).max(150),
  description: z.string().min(10).max(2000),
  priority: z.enum(TICKET_PRIORITIES).default('NORMAL'),
  trackingCode: z.string().trim().max(64).optional(), // پروندهٔ مرتبط (برای درخواست دسترسی به مدرک لازم است)
  username: z.string().trim().max(64).optional(), // کاربری که مشکل دارد
});

/** فهرست تیکت‌ها (فقط مشخصات فنی؛ هیچ محتوای پرونده‌ای برنمی‌گردد). */
export async function GET(req: NextRequest) {
  const a = await requirePerm('ticket.manage');
  if (!a) return forbidden();
  const status = req.nextUrl.searchParams.get('status');
  const rows = await db.supportTicket.findMany({
    where: status ? {status} : undefined,
    orderBy: {createdAt: 'desc'},
    take: 100,
    select: {
      id: true, subject: true, status: true, priority: true, reporterId: true, assigneeId: true,
      requestId: true, resolution: true, createdAt: true, updatedAt: true, resolvedAt: true,
    },
  });
  return NextResponse.json({tickets: rows});
}

export async function POST(req: NextRequest) {
  const a = await requirePerm('ticket.manage');
  if (!a) return forbidden();
  const rl = await rateLimitShared('ticket-create:' + a.id, 30, 60 * 60_000);
  if (!rl.ok) return tooMany(rl.retryAfter);
  const p = createSchema.safeParse(await req.json().catch(() => null));
  if (!p.success) return badInput();

  const request = p.data.trackingCode
    ? await db.consularRequest.findUnique({where: {trackingCode: p.data.trackingCode}, select: {id: true}})
    : null;
  if (p.data.trackingCode && !request) return badInput('پرونده‌ای با این کد رهگیری یافت نشد.');
  const affected = p.data.username
    ? await db.user.findUnique({where: {username: p.data.username.toLowerCase()}, select: {id: true}})
    : null;
  if (p.data.username && !affected) return badInput('کاربر یافت نشد.');

  const ticket = await db.$transaction(async (tx) => {
    const t = await tx.supportTicket.create({
      data: {
        subject: normalizeText(p.data.subject, 150),
        description: normalizeText(p.data.description, 2000),
        priority: p.data.priority,
        reporterId: a.id,
        assigneeId: a.id,
        requestId: request?.id ?? null,
        affectedUserId: affected?.id ?? null,
      },
      select: {id: true},
    });
    await writeAuditTx(tx, a.id, 'TICKET_CREATED', t.id);
    return t;
  });
  return NextResponse.json({ok: true, id: ticket.id}, {status: 201});
}
