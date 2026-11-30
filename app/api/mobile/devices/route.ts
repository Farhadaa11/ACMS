import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession, audit } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const noStore = { 'Cache-Control': 'no-store, private' };


export async function GET() {
  const session = await getSession();
  if (!session || session.channel !== 'mobile' || session.role !== 'CITIZEN') {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401, headers: noStore });
  }
  const devices = await db.mobileDevice.findMany({
    where: { userId: session.id },
    orderBy: { lastSeenAt: 'desc' },
    select: { id: true, label: true, platform: true, appVersion: true, firstSeenAt: true, lastSeenAt: true, revokedAt: true },
  });
  return NextResponse.json({ devices }, { headers: noStore });
}


export async function DELETE(req: NextRequest) {
  const session = await getSession();
  if (!session || session.channel !== 'mobile' || session.role !== 'CITIZEN') {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401, headers: noStore });
  }
  const deviceId = req.nextUrl.searchParams.get('deviceId');
  if (!deviceId || !/^[A-Za-z0-9_-]{22,64}$/.test(deviceId)) {
    return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400, headers: noStore });
  }
  const changed = await db.mobileDevice.updateMany({
    where: { id: deviceId, userId: session.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (changed.count) {
    await db.mobileSession.updateMany({
      where: { userId: session.id, deviceId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'DEVICE_REVOKED' },
    });
    await audit(session.id, 'MOBILE_DEVICE_REVOKED', deviceId);
  }
  return NextResponse.json({ ok: true, revoked: changed.count === 1 }, { headers: noStore });
}
