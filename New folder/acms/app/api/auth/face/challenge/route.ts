import {NextRequest,NextResponse} from 'next/server';
import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';import {newChallenge} from '@/lib/login-flow';
export const dynamic='force-dynamic';
// چالش زنده‌بودن برای ثبت‌نام (ناشناس). چالش ورود فقط پس از رمز درست و در پاسخ /api/auth/login ساخته می‌شود.
export async function POST(req:NextRequest){
 const ip=clientIp(req);const rl=await rateLimitShared('face-chal:'+ip,20,10*60_000);
 if(!rl.ok)return NextResponse.json({error:'درخواست بیش از حد مجاز است. بعداً تلاش کنید.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}});
 const c=await newChallenge('REGISTER',null,ip);return NextResponse.json({challengeId:c.id,steps:c.steps,voiceCode:c.voiceCode,expiresAt:c.expiresAt})}
