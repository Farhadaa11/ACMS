import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const session = await getSession();
  if (!session || session.channel !== 'mobile' || session.role !== 'CITIZEN') {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }
  const user = await db.user.findUnique({
    where: { id: session.id },
    select: { id: true, username: true, fullName: true, role: true, active: true },
  });
  if (!user || !user.active || user.role !== 'CITIZEN') {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ user }, { headers: { 'Cache-Control': 'no-store, private' } });
}
