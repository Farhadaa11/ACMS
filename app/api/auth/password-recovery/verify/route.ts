import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {clientIp} from '@/lib/ratelimit';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {codesMatch} from '@/lib/notifications/messenger-core';
import {RECOVERY_OTP_PURPOSE,RECOVERY_TOKEN_PURPOSE,RECOVERY_MAX_ATTEMPTS,RECOVERY_TOKEN_TTL_MS,generateRecoveryToken,normalizeRecoveryCode,recoveryHash,contactHash} from '@/lib/password-recovery-core';
export const runtime='nodejs';export const dynamic='force-dynamic';
const schema=z.object({challengeId:z.string().min(8).max(128),code:z.string().min(4).max(12)});
const fail=(message:string,status=400)=>NextResponse.json({error:message},{status});
export async function POST(req:NextRequest){
 const ip=clientIp(req);const rl=await rateLimitShared(`pwrec-verify-ip:${ip}`,20,15*60_000);if(!rl.ok)return fail('تلاش‌های تأیید بیش از حد مجاز است. بعداً تلاش کنید.',429);
 const parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return fail('کد تأیید معتبر نیست.');
 const code=normalizeRecoveryCode(parsed.data.code);if(!/^\d{6}$/.test(code))return fail('کد تأیید معتبر نیست.');
 try{
  const secret=process.env.PASSWORD_RECOVERY_PEPPER||process.env.OTP_PEPPER;if(!secret||Buffer.byteLength(secret)<32)return fail('سرویس بازیابی رمز پیکربندی نشده است.',503);
  const row=await db.oTPVerification.findUnique({where:{id:parsed.data.challengeId}});
  if(!row||!['EMAIL','SMS'].includes(String(row.channel))||row.purpose!==RECOVERY_OTP_PURPOSE||!row.userId||row.consumedAt||row.expiresAt<=new Date()||row.attempts>=RECOVERY_MAX_ATTEMPTS)return fail('کد نادرست یا منقضی شده است.');
  const account=await db.user.findUnique({where:{id:row.userId},select:{email:true,emailVerifiedAt:true,phone:true,phoneVerifiedAt:true,active:true,role:true}});
  const contact=row.channel==='EMAIL'?(account?.emailVerifiedAt&&account?.email?account.email:null):(account?.phoneVerifiedAt&&account?.phone?account.phone:null);
  if(!account?.active||account.role!=='CITIZEN'||!contact||!codesMatch(contactHash(contact,secret),row.phoneHash))return fail('کد نادرست یا منقضی شده است.');
  const claimed=await db.oTPVerification.updateMany({where:{id:row.id,purpose:RECOVERY_OTP_PURPOSE,channel:row.channel,userId:row.userId,consumedAt:null,expiresAt:{gt:new Date()},attempts:{lt:RECOVERY_MAX_ATTEMPTS}},data:{attempts:{increment:1}}});if(claimed.count!==1)return fail('کد نادرست یا منقضی شده است.');
  const correct=codesMatch(recoveryHash(code,RECOVERY_OTP_PURPOSE,secret),row.codeHash);
  if(!correct)return fail('کد نادرست یا منقضی شده است.');
  const token=generateRecoveryToken();const now=new Date();
  const consumed=await db.oTPVerification.updateMany({where:{id:row.id,purpose:RECOVERY_OTP_PURPOSE,consumedAt:null,expiresAt:{gt:now}},data:{consumedAt:now}});if(consumed.count!==1)return fail('کد قبلاً استفاده شده یا منقضی شده است.');
  await db.oTPVerification.create({data:{userId:row.userId,channel:'RESET_TOKEN',purpose:RECOVERY_TOKEN_PURPOSE,ipAddress:ip,codeHash:recoveryHash(token,RECOVERY_TOKEN_PURPOSE,secret),expiresAt:new Date(now.getTime()+RECOVERY_TOKEN_TTL_MS)}});
  return NextResponse.json({ok:true,resetToken:token,expiresInSeconds:Math.floor(RECOVERY_TOKEN_TTL_MS/1000)});
 }catch(e){console.error('[password-recovery:verify]',e instanceof Error?e.message:'unexpected');return fail('فعلاً امکان تأیید کد وجود ندارد.',503)}
}
