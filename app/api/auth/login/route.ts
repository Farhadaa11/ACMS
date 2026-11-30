import {NextRequest,NextResponse} from 'next/server';
import bcrypt from 'bcryptjs';
import {z} from 'zod';
import {db} from '@/lib/db';
import {audit} from '@/lib/auth';
import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {otpRequirement,startOtpChallenge,startEmailOtpChallenge} from '@/lib/otp-login';
import {afterFactors} from '@/lib/login-flow';
import {isLocked} from '@/lib/login-policy';import {recordLoginFailure} from '@/lib/login-failure';import {tempPasswordStatus} from '@/lib/biometric-access-core';import {recordSecurityEvent} from '@/lib/security-events';import {safeUsername} from '@/lib/security-core';

const schema=z.object({username:z.string().trim().min(3).max(64),password:z.string().min(8).max(128)});
const WRONG='نام کاربری یا رمز عبور نادرست است.';
const reply=(error:string,status:number,headers?:Record<string,string>)=>NextResponse.json({error},{status,headers});

// هش ساختگی: برای نام کاربری ناموجود هم bcrypt اجرا می‌شود تا زمان پاسخ، وجود یا نبود حساب را لو ندهد.
let dummyHash:string|undefined;
const dummy=()=>dummyHash??=bcrypt.hashSync('timing-equalizer',12);

export async function POST(req:NextRequest){
 const ip=clientIp(req);
 const byIp=await rateLimitShared('login:'+ip,20,10*60_000);
 if(!byIp.ok){await recordSecurityEvent('RATE_LIMITED',{req,ip,path:'/api/auth/login',detail:'ip'});return reply('تلاش‌های ورود بیش از حد مجاز است. بعداً دوباره تلاش کنید.',429,{'retry-after':String(byIp.retryAfter)})}

 const parsed=schema.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return reply('اطلاعات ورودی معتبر نیست.',400);
 const username=parsed.data.username.toLowerCase();
 const {password}=parsed.data;

 // سقف جداگانه برای هر (IP، نام کاربری): حدس‌زدن رمز یک حساب از یک مبدأ زودتر مسدود می‌شود.
 const byName=await rateLimitShared(`login:${ip}:${username}`,8,10*60_000);
 if(!byName.ok){await recordSecurityEvent('RATE_LIMITED',{req,ip,path:'/api/auth/login',detail:'user:'+safeUsername(username)});return reply('تلاش‌های ورود بیش از حد مجاز است. بعداً دوباره تلاش کنید.',429,{'retry-after':String(byName.retryAfter)})}

 try{
  const user=await db.user.findUnique({where:{username}});
  const passwordOk=await bcrypt.compare(password,user?.passwordHash??dummy());
  if(!user||!user.active||isLocked(user)||tempPasswordStatus(user as any,new Date())==='EXPIRED'){await recordSecurityEvent(user?'LOGIN_BLOCKED':'LOGIN_FAILED',{req,ip,userId:user?.id,path:'/api/auth/login',detail:'user:'+safeUsername(username)});return reply(WRONG,401)}
  if(!passwordOk){
   await recordLoginFailure(db,user.id);
   await recordSecurityEvent('LOGIN_FAILED',{req,ip,userId:user.id,path:'/api/auth/login',detail:'user:'+safeUsername(username)});
   return reply(WRONG,401);
  }

  // مرحلهٔ دوم (کد روبیکا) طبق OTP_LOGIN_MODE؛ تا تأیید کد هیچ نشستی ساخته نمی‌شود.
  const emailOtpEnabled=String(process.env.EMAIL_OTP_ENABLED||'false').toLowerCase()==='true'&&!!(process.env.RESEND_API_KEY&&process.env.OTP_EMAIL_FROM&&user.email&&user.emailVerifiedAt);
  const need=await otpRequirement(user);
  if(need==='BLOCK'&&!emailOtpEnabled)return reply('برای ورود باید حساب روبیکای شما به سامانه متصل باشد. با مدیر سامانه تماس بگیرید.',403);
  if(need==='OTP'||(need==='BLOCK'&&emailOtpEnabled)){
   // Prefer email OTP for accounts with a configured address and server email provider; otherwise retain Rubika.
   const c=emailOtpEnabled?await startEmailOtpChallenge(user.id,user.email!,ip):await startOtpChallenge(user.id,ip);
   if(!c.ok){
    await audit(user.id,'OTP_SEND_'+c.reason+(emailOtpEnabled?'_EMAIL':'_RUBIKA'));
    return c.reason==='RATE'
     ?reply('تعداد درخواست کد زیاد است. چند دقیقه بعد تلاش کنید.',429)
     :reply(emailOtpEnabled?'ارسال کد ایمیلی ممکن نشد. دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.':'ارسال کد از طریق روبیکا ممکن نشد. دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.',503);
   }
   return NextResponse.json({ok:true,otpRequired:true,otpChannel:emailOtpEnabled?'EMAIL':'RUBIKA',challengeId:c.challengeId});
  }
  const r=await afterFactors(user,ip,'PASSWORD');
  return NextResponse.json(r.body,{status:r.code});
 }catch(e){
  // خطای زیرساخت (دیتابیس، پیکربندی) دیگر به‌شکل «ورودی نامعتبر» پنهان نمی‌شود.
  console.error('[login] unexpected error',e instanceof Error?e.message:e);
  return reply('خطای داخلی سامانه؛ دوباره تلاش کنید.',500);
 }
}
