import {NextRequest,NextResponse} from 'next/server';import {usableRate} from '@/lib/rate/service';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){const rl=await rateLimitShared('rate-pub:'+clientIp(req),60,60_000);if(!rl.ok)return NextResponse.json({error:'too many'},{status:429});
 const p=await usableRate();if(!p.usable)return NextResponse.json({available:false,reason:p.reason});
 return NextResponse.json({available:true,rate:p.usable.rate,currency:'IRT',per:'USD',source:p.usable.isManual?'نرخ مدیریتی':p.usable.source,fetchedAt:p.usable.fetchedAt,ageMinutes:p.usable.ageMinutes,stale:p.usable.level==='STALE',manual:p.usable.isManual})}
