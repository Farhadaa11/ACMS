import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {getSession,audit} from '@/lib/auth';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {codesMatch} from '@/lib/notifications/messenger-core';
import {RECOVERY_MAX_ATTEMPTS,normalizeRecoveryCode,recoveryHash,contactHash} from '@/lib/password-recovery-core';
export const runtime='nodejs';export const dynamic='force-dynamic';
const schema=z.object({challengeId:z.string().min(8).max(128),code:z.string().min(4).max(12)});
const fail=(message:string,status=400)=>NextResponse.json({error:message},{status});
export async function POST(req:NextRequest){
 const session=await getSession();if(!session||session.role!=='CITIZEN')return fail('نشست معتبر نیست.',401);
 const rl=await rateLimitShared(`phone-verify-code:${session.id}`,15,15*60_000);if(!rl.ok)return fail('تلاش‌های تأیید بیش از حد مجاز است.',429);
 const parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return fail('کد تأیید معتبر نیست.');const code=normalizeRecoveryCode(parsed.data.code);if(!/^\d{6}$/.test(code))return fail('کد تأیید معتبر نیست.');
 try{
  const secret=process.env.PASSWORD_RECOVERY_PEPPER||process.env.OTP_PEPPER;if(!secret||Buffer.byteLength(secret)<32)return fail('سرویس تأیید شماره پیکربندی نشده است.',503);
  const row=await db.oTPVerification.findUnique({where:{id:parsed.data.challengeId}});const purpose='PHONE_VERIFY';const current=await db.user.findUnique({where:{id:session.id},select:{phone:true}});if(!current?.phone||!row||!codesMatch(contactHash(current.phone,secret),row.phoneHash))return fail('کد نادرست یا منقضی شده است.');
  if(!row||row.userId!==session.id||row.purpose!==purpose||row.channel!=='SMS'||row.consumedAt||row.expiresAt<=new Date()||row.attempts>=RECOVERY_MAX_ATTEMPTS)return fail('کد نادرست یا منقضی شده است.');
  const bumped=await db.oTPVerification.updateMany({where:{id:row.id,userId:session.id,purpose,channel:'SMS',consumedAt:null,expiresAt:{gt:new Date()},attempts:{lt:RECOVERY_MAX_ATTEMPTS}},data:{attempts:{increment:1}}});if(bumped.count!==1)return fail('کد نادرست یا منقضی شده است.');
  if(!codesMatch(recoveryHash(code,purpose,secret),row.codeHash))return fail('کد نادرست یا منقضی شده است.');
  const now=new Date();const used=await db.oTPVerification.updateMany({where:{id:row.id,userId:session.id,purpose,consumedAt:null,expiresAt:{gt:now}},data:{consumedAt:now}});if(used.count!==1)return fail('کد قبلاً استفاده شده است.');
  await db.user.update({where:{id:session.id},data:{phoneVerifiedAt:now}});await audit(session.id,'PHONE_VERIFIED','SMS').catch(()=>{});
  return NextResponse.json({ok:true,message:'شماره موبایل تأیید شد.'});
 }catch(e){console.error('[phone-verification:verify]',e instanceof Error?e.message:'unexpected');return fail('تأیید شماره انجام نشد. دوباره تلاش کنید.',503)}
}
