import {NextRequest,NextResponse} from 'next/server';
import {audit} from '@/lib/auth';import {bearerMatches} from '@/lib/http-core';import {purgeExpired} from '@/lib/face/session-store';
export const dynamic='force-dynamic';
/** ط­ط°ظپ ع¯ط²ط§ط±ط´â€Œظ‡ط§غŒ ط´ظˆط§ظ‡ط¯ ط¨غŒظˆظ…طھط±غŒع© ظˆ ظ‡ط´â€Œظ‡ط§غŒ طµط¯ط§غŒ ظ…ظ†ظ‚ط¶غŒ (ACMS_EVIDENCE_RETENTION_DAYSطŒ ظ¾غŒط´â€Œظپط±ط¶ غ¹غ°). ط±ظˆط²ط§ظ†ظ‡ طµط¯ط§ ط¨ط²ظ†غŒط¯. */
async function run(req:NextRequest){
 if(!bearerMatches(req.headers.get('authorization'),process.env.CRON_SECRET))return NextResponse.json({error:'unauthorized'},{status:401});
 const r=await purgeExpired();await audit(undefined,'BIOMETRIC_RETENTION_PURGE',undefined,JSON.stringify(r));return NextResponse.json(r)}
export const POST=run;
