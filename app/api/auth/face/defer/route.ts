import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {audit} from '@/lib/auth';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {finishLogin} from '@/lib/otp-login';import {homeOf} from '@/lib/login-flow';
import {recordSecurityEvent} from '@/lib/security-events';
import {readJson} from '@/lib/face/http';
import {encText} from '@/lib/docs';
import {retentionDays} from '@/lib/face/session-store';
import {isDeferReason,canDeferRole,canDeferChallenge} from '@/lib/face-review-core';
export const dynamic='force-dynamic';export const runtime='nodejs';
const bad=(error:string,status=409)=>NextResponse.json({ok:false,error,retry:false},{status});
/**
 * ادامهٔ ورود شهروند بدون تأیید قطعی چهره (گیرکردن/پایان زمان/قطع دوربین).
 * شرط‌ها: رمز (و کد روبیکا) قبلاً درست بوده (چالش LOGIN سمت سرور)، چالش منقضی/مصرف‌شده نیست، هیچ شکست صریح (عدم تطابق/ضدجعل) ثبت نشده،
 * و کاربر شهروند است. نشست ساخته می‌شود اما کاربر «در انتظار تأیید کارمند» علامت می‌خورد و درخواست‌های بعدی‌اش PENDING می‌شوند.
 */
export async function POST(req:NextRequest){
 try{
  const ip=clientIp(req);const rl=await rateLimitShared('face-defer:'+ip,10,10*60_000);if(!rl.ok)return bad('تعداد تلاش‌ها بیش از حد مجاز است.',429);
  const b=await readJson(req,5_000);
  if(!b||typeof b.challengeId!=='string'||!b.challengeId||b.challengeId.length>64||!isDeferReason(b.reason))return bad('درخواست نامعتبر است.',400);
  const ch=await db.faceChallenge.findUnique({where:{id:b.challengeId}});
  if(!ch||!canDeferChallenge(ch))return bad('این مرحله قابل ادامه با بررسی کارمند نیست؛ دوباره وارد شوید.');
  const user=await db.user.findUnique({where:{id:ch.userId!}});
  if(!user||!user.active||(user.lockedUntil&&user.lockedUntil.getTime()>Date.now()))return bad('حساب کاربری در دسترس نیست یا موقتاً قفل شده است.',403);
  if(!canDeferRole(user.role))return bad('برای این نقش، تأیید چهره الزامی است و قابل رد شدن نیست.',403);
  // مصرف اتمی چالش: یک چالش فقط یک‌بار می‌تواند نشست بسازد.
  const used=await db.faceChallenge.updateMany({where:{id:ch.id,consumedAt:null},data:{consumedAt:new Date(),outcome:'REVIEW'}});
   if(used.count!==1)return bad('چالش نامعتبر یا در حال پردازش است.');
   // بدون این رکورد، صف بررسی کارمند کاربر را بی‌reviewId نشان می‌دهد و تصمیم ممکن نیست.
   await db.biometricEvidence.create({data:{challengeId:ch.id,purpose:'LOGIN',userId:user.id,outcome:'REVIEW',riskScore:0,reportEnc:encText(JSON.stringify({outcome:'REVIEW',risk:0,warnings:['DEFER:'+b.reason],deferred:true,reason:b.reason,at:new Date().toISOString()})),reviewStatus:'PENDING',retainUntil:new Date(Date.now()+retentionDays()*86_400_000)}});
   await db.user.update({where:{id:user.id},data:{faceReviewStatus:'PENDING',faceReviewAt:new Date(),faceReviewReason:b.reason}});
  await finishLogin(user,`${ch.method||'PASSWORD'}_FACE_DEFERRED`);
  await audit(user.id,'FACE_DEFERRED',undefined,b.reason).catch(()=>{});
  await recordSecurityEvent('FACE_FAILED',{req,ip,userId:user.id,path:'/api/auth/face/defer',detail:'DEFERRED:'+b.reason}).catch(()=>{});
  return NextResponse.json({ok:true,review:true,role:user.role,redirect:await homeOf(user)})}
 catch(e){console.error('[face/defer]',e);return NextResponse.json({ok:false,error:'خطای داخلی؛ دوباره تلاش کنید.',retry:true},{status:500})}}
