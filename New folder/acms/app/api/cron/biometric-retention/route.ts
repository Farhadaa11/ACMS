import {NextRequest,NextResponse} from 'next/server';
import {audit} from '@/lib/auth';import {bearerMatches} from '@/lib/http-core';import {purgeExpired} from '@/lib/face/session-store';
export const dynamic='force-dynamic';
/** حذف گزارش‌های شواهد بیومتریک و هش‌های صدای منقضی (ACMS_EVIDENCE_RETENTION_DAYS، پیش‌فرض ۹۰). روزانه صدا بزنید. */
async function run(req:NextRequest){
 if(!bearerMatches(req.headers.get('authorization'),process.env.CRON_SECRET))return NextResponse.json({error:'unauthorized'},{status:401});
 const r=await purgeExpired();await audit(undefined,'BIOMETRIC_RETENTION_PURGE',undefined,JSON.stringify(r));return NextResponse.json(r)}
export const GET=run;export const POST=run;
