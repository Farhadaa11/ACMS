import { NextRequest, NextResponse } from 'next/server';
import { bearerMatches } from '@/lib/http-core';
import { scanStepSla } from '@/lib/workflow-engine';
export const dynamic = 'force-dynamic';
const ok = (req: NextRequest) => bearerMatches(req.headers.get('authorization'), process.env.CRON_SECRET);
/** اسکن SLA مرحله‌ای: رویدادهای هشدار/نقض را یک‌بار ثبت می‌کند. هر ۱۵ دقیقه صدا بزنید. */
async function run(req: NextRequest) {
  if (!ok(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  return NextResponse.json(await scanStepSla());
}
export const GET = run; export const POST = run;
