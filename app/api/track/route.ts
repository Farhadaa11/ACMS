import {NextRequest,NextResponse} from 'next/server';import {db} from '@/lib/db';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
const mask=(n:string)=>{const p=n.trim().split(/\s+/);return p[0]+(p.length>1?' ***':'')};
export async function GET(req:NextRequest){const rl=await rateLimitShared('track:'+clientIp(req),30,60_000);if(!rl.ok)return NextResponse.json({error:'تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}});
 const code=(req.nextUrl.searchParams.get('code')||'').trim().toUpperCase();if(code.length<6||code.length>40)return NextResponse.json({error:'کد رهگیری معتبر نیست.'},{status:400});
 const r=await db.consularRequest.findUnique({where:{trackingCode:code},include:{service:{select:{title:true}},events:{orderBy:{createdAt:'asc'},select:{status:true,message:true,createdAt:true}}}});
 if(!r)return NextResponse.json({error:'پرونده‌ای با این کد یافت نشد.'},{status:404});
 return NextResponse.json({trackingCode:r.trackingCode,applicantName:mask(r.applicantName),status:r.status,paymentStatus:r.paymentStatus,service:r.service,events:r.events})}
