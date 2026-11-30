import {NextRequest,NextResponse} from 'next/server';import {verifyToken} from '@/lib/esign-core';import {rateLimitShared} from '@/lib/ratelimit-shared';import {clientIp} from '@/lib/ratelimit';
export const dynamic='force-dynamic';
/** بررسی اصالت سند امضاشده: ?t=<توکن>. فقط نوع، شمارهٔ مرجع، زمان و مُصدِر را برمی‌گرداند. */
export async function GET(req:NextRequest){
 const rl=await rateLimitShared('verify:'+clientIp(req),30,60_000);if(!rl.ok)return NextResponse.json({valid:false,error:'TOO_MANY'},{status:429});
 const pub=process.env.ESIGN_PUBLIC_KEY_PEM;if(!pub)return NextResponse.json({valid:false,error:'NOT_CONFIGURED'},{status:503});
 const r=verifyToken(req.nextUrl.searchParams.get('t')||'',pub);
 if(!r.ok)return NextResponse.json({valid:false,reason:r.reason},{status:200});
 const {kind,ref,issuedAt,issuer,signerName,signerTitle}=r.payload;return NextResponse.json({valid:true,code:r.code,kind,ref,issuedAt,issuer,signerName,signerTitle})}
