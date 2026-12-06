import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import bcrypt from 'bcryptjs';
import {db} from '@/lib/db';
import {audit} from '@/lib/auth';
import {clientIp} from '@/lib/ratelimit';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {RECOVERY_OTP_PURPOSE,RECOVERY_TOKEN_PURPOSE,validNewPassword,recoveryHash} from '@/lib/password-recovery-core';
export const runtime='nodejs';export const dynamic='force-dynamic';
const schema=z.object({resetToken:z.string().min(32).max(128),password:z.string().min(10).max(128),confirmPassword:z.string().min(10).max(128)});
const fail=(message:string,status=400)=>NextResponse.json({error:message},{status});
export async function POST(req:NextRequest){
 const ip=clientIp(req);const rl=await rateLimitShared(`pwrec-reset-ip:${ip}`,10,15*60_000);if(!rl.ok)return fail('درخواست‌های تغییر رمز بیش از حد مجاز است. بعداً تلاش کنید.',429);
 const parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return fail('اطلاعات رمز جدید معتبر نیست.');
 const {resetToken,password,confirmPassword}=parsed.data;if(password!==confirmPassword)return fail('رمز جدید و تکرار آن یکسان نیست.');
 if(!validNewPassword(password))return fail('رمز باید ۱۰ تا ۷۲ کاراکتر و شامل حرف کوچک، حرف بزرگ، عدد و نشانه باشد.');
 try{
  const secret=process.env.PASSWORD_RECOVERY_PEPPER||process.env.OTP_PEPPER;if(!secret||Buffer.byteLength(secret)<32)return fail('سرویس بازیابی رمز پیکربندی نشده است.',503);
  const hash=recoveryHash(resetToken,RECOVERY_TOKEN_PURPOSE,secret);const now=new Date();
  const recovery=await db.oTPVerification.findFirst({where:{purpose:RECOVERY_TOKEN_PURPOSE,channel:'RESET_TOKEN',codeHash:hash,consumedAt:null,expiresAt:{gt:now}},select:{id:true,userId:true}});
  if(!recovery?.userId)return fail('درخواست بازیابی معتبر نیست یا منقضی شده است.');
  const user=await db.user.findUnique({where:{id:recovery.userId},select:{id:true,active:true,role:true}});if(!user||!user.active||user.role!=='CITIZEN')return fail('درخواست بازیابی معتبر نیست یا منقضی شده است.');
  const passwordHash=await bcrypt.hash(password,12);
  await db.$transaction(async tx=>{
   const consume=await tx.oTPVerification.updateMany({where:{id:recovery.id,purpose:RECOVERY_TOKEN_PURPOSE,channel:'RESET_TOKEN',consumedAt:null,expiresAt:{gt:now}},data:{consumedAt:now}});
   if(consume.count!==1)throw new Error('RECOVERY_TOKEN_CONSUMED');
   await tx.user.update({where:{id:user.id},data:{passwordHash,sessionVersion:{increment:1},failedLogins:0,lockedUntil:null,mustChangePassword:false,tempPasswordExpiresAt:null}});
   await tx.mobileSession.updateMany({where:{userId:user.id,revokedAt:null},data:{revokedAt:now,revokedReason:'PASSWORD_RECOVERY'}});
   await tx.webAuthnCredential.updateMany({where:{userId:user.id,revokedAt:null},data:{revokedAt:now,revokedReason:'PASSWORD_RECOVERY'}});
   await tx.oTPVerification.updateMany({where:{userId:user.id,purpose:RECOVERY_OTP_PURPOSE,consumedAt:null},data:{consumedAt:now}});
  });
  await audit(user.id,'PASSWORD_RECOVERY_COMPLETED','SELF','password reset via verified recovery channel').catch(()=>{});
  return NextResponse.json({ok:true,message:'رمز عبور با موفقیت تغییر کرد. اکنون با رمز جدید وارد شوید.'});
 }catch(e){if(e instanceof Error&&e.message==='RECOVERY_TOKEN_CONSUMED')return fail('درخواست بازیابی قبلاً استفاده شده است.');console.error('[password-recovery:reset]',e instanceof Error?e.message:'unexpected');return fail('تغییر رمز انجام نشد. دوباره تلاش کنید.',503)}
}
