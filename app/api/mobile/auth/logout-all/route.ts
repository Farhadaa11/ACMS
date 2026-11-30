import { NextResponse } from 'next/server';
import { getSession, audit } from '@/lib/auth';
import { getMobileDeps } from '@/lib/mobile/deps';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';


export async function POST() {
  const session = await getSession();
  if (!session || session.channel !== 'mobile' || session.role !== 'CITIZEN') {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }
  await getMobileDeps().sessions.logoutAll(session.id);
  await audit(session.id, 'MOBILE_LOGOUT_ALL', 'mobile-sessions');
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store, private' } });
}
