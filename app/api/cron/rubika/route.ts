import {NextRequest,NextResponse} from 'next/server';import {bearerMatches} from '@/lib/http-core';import {tick} from '@/lib/notifications/service';
export const dynamic='force-dynamic';
const ok=(req:NextRequest)=>bearerMatches(req.headers.get('authorization'),process.env.CRON_SECRET);
async function run(req:NextRequest){if(!ok(req))return NextResponse.json({error:'unauthorized'},{status:401});return NextResponse.json(await tick())}
export const GET=run;export const POST=run;
