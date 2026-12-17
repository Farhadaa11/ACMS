import {NextRequest,NextResponse} from 'next/server';import {bearerMatches} from '@/lib/http-core';import {refreshRate} from '@/lib/rate/service';
export const dynamic='force-dynamic';
const ok=(req:NextRequest)=>bearerMatches(req.headers.get('authorization'),process.env.CRON_SECRET);
async function run(req:NextRequest){if(!ok(req))return NextResponse.json({error:'unauthorized'},{status:401});const r=await refreshRate('CRON');return NextResponse.json(r,{status:r.ok?200:502})}
export const GET=run;export const POST=run;
