import { NextRequest, NextResponse } from 'next/server';
import { bearerMatches } from '@/lib/http-core';
import { scanStepSla } from '@/lib/workflow-engine';
export const dynamic = 'force-dynamic';
const ok = (req: NextRequest) => bearerMatches(req.headers.get('authorization'), process.env.CRON_SECRET);
/** ط§ط³ع©ظ† SLA ظ…ط±ط­ظ„ظ‡â€Œط§غŒ: ط±ظˆغŒط¯ط§ط¯ظ‡ط§غŒ ظ‡ط´ط¯ط§ط±/ظ†ظ‚ط¶ ط±ط§ غŒع©â€Œط¨ط§ط± ط«ط¨طھ ظ…غŒâ€Œع©ظ†ط¯. ظ‡ط± غ±غµ ط¯ظ‚غŒظ‚ظ‡ طµط¯ط§ ط¨ط²ظ†غŒط¯. */
async function run(req: NextRequest) {
  if (!ok(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  return NextResponse.json(await scanStepSla());
}
export const POST = run;
