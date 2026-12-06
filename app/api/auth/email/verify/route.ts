import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {clientIp} from '@/lib/ratelimit';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {normalizeEmail,verifyEmailChallenge} from '@/lib/email-verification';
import {db} from '@/lib/db';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const schema=z.object({challengeId:z.string().min(8).max(128),email:z.string().email().max(254),code:z.string().length(6).regex(/^\d{6}$/)});
export async function POST(req:NextRequest){
 const rl=await rateLimitShared(`email-verify:${clientIp(req)}`,15,15*60_000);
 if(!rl.ok)return NextResponse.json({error:'تعداد تلاش‌ها زیاد است. بعداً دوباره امتحان کنید.',code:'RATE_LIMITED'},{status:429,headers:{'Retry-After':String(rl.retryAfter)}});
 const p=schema.safeParse(await req.json().catch(()=>null));
 if(!p.success)return NextResponse.json({error:'کد تأیید یا ایمیل معتبر نیست.',code:'EMAIL_VERIFY_INVALID'},{status:400});
 try{
  const email=await verifyEmailChallenge(p.data.challengeId,normalizeEmail(p.data.email),p.data.code);
  if(!email)return NextResponse.json({error:'کد نادرست یا منقضی شده است.',code:'EMAIL_VERIFY_FAILED'},{status:400});
  const now=new Date();
  const updated=await db.user.updateMany({where:{email:email,role:'CITIZEN',emailVerifiedAt:null},data:{emailVerifiedAt:now,active:true}});
  if(updated.count!==1)return NextResponse.json({error:'حساب برای این ایمیل یافت نشد.',code:'EMAIL_ACCOUNT_NOT_FOUND'},{status:404});
  return NextResponse.json({ok:true,emailVerified:true,status:'email_verified',next:'biometric_enrollment',email});
 }catch{
  return NextResponse.json({error:'سرویس تأیید ایمیل در دسترس نیست.',code:'EMAIL_VERIFY_UNAVAILABLE'},{status:503});
 }
}
