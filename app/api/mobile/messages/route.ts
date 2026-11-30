import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession } from '@/lib/auth';

/** Narrow, mobile-only message feed. Never expose messages for another citizen. */
export async function GET() {
  const session = await getSession();
  if (!session || session.role !== 'CITIZEN' || session.channel !== 'mobile') {
    return NextResponse.json({ error: 'دسترسی مجاز نیست.' }, { status: 401 });
  }
  const rows = await db.message.findMany({
    where: { userId: session.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { id: true, requestId: true, body: true, createdAt: true },
  });
  const requestIds = Array.from(new Set(rows.map((m) => m.requestId).filter((id): id is string => !!id)));
  const requests = requestIds.length ? await db.consularRequest.findMany({
    where: { id: { in: requestIds }, userId: session.id },
    select: { id: true, trackingCode: true },
  }) : [];
  const trackingByRequestId = new Map(requests.map((r) => [r.id, r.trackingCode]));
  return NextResponse.json({ items: rows.map((m) => ({
    id: m.id,
    requestId: m.requestId,
    trackingCode: m.requestId ? trackingByRequestId.get(m.requestId) ?? null : null,
    body: m.body,
    createdAt: m.createdAt.toISOString(),
  })) });
}
