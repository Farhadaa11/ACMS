import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {getSession,audit} from '@/lib/auth';
import {clientIp} from '@/lib/ratelimit';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {generateRecoveryCode,RECOVERY_OTP_TTL_MS,recoveryHash,maskPhone,contactHash} from '@/lib/password-recovery-core';
import {sendPasswordRecoverySms} from '@/lib/notifications/password-recovery';
export const runtime='nodejs';export const dynamic='force-dynamic';
const fail=(message:string,status=400)=>NextResponse.json({error:message},{status});
export async function POST(req:NextRequest){
 const session=await getSession();if(!session||session.role!=='CITIZEN')return fail('برای تأیید شماره، ابتدا وارد حساب شهروندی شوید.',401);
 const ip=clientIp(req);const rl=await rateLimitShared(`phone-verify:${session.id}`,3,15*60_000);if(!rl.ok)return fail('درخواست کد بیش از حد مجاز است. بعداً تلاش کنید.',429);
 try{
  const user=await db.user.findUnique({where:{id:session.id},select:{phone:true,phoneVerifiedAt:true}});if(!user?.phone)return fail('شماره موبایل در حساب شما ثبت نشده است.');if(user.phoneVerifiedAt)return NextResponse.json({ok:true,alreadyVerified:true});
  const secret=process.env.PASSWORD_RECOVERY_PEPPER||process.env.OTP_PEPPER;if(!secret||Buffer.byteLength(secret)<32)return fail('سرویس تأیید شماره پیکربندی نشده است.',503);
  const code=generateRecoveryCode();const purpose='PHONE_VERIFY';
  await db.oTPVerification.updateMany({where:{userId:session.id,purpose,channel:'SMS',consumedAt:null},data:{consumedAt:new Date()}});
  const row=await db.oTPVerification.create({data:{userId:session.id,channel:'SMS',purpose,ipAddress:ip,phoneHash:contactHash(user.phone,secret),codeHash:recoveryHash(code,purpose,secret),expiresAt:new Date(Date.now()+RECOVERY_OTP_TTL_MS)}});
  const result=await sendPasswordRecoverySms(user.phone,code,`کد تأیید شماره ACMS: ${code} | اعتبار: ۵ دقیقه`);
  if(!result.ok){await db.oTPVerification.updateMany({where:{id:row.id,consumedAt:null},data:{consumedAt:new Date()}});return fail('ارسال پیامک انجام نشد. تنظیمات سرویس پیامک را بررسی کنید.',503)}
  await audit(session.id,'PHONE_VERIFICATION_REQUESTED','SMS').catch(()=>{});
  return NextResponse.json({ok:true,challengeId:row.id,maskedPhone:maskPhone(user.phone),expiresInSeconds:300});
 }catch(e){console.error('[phone-verification:start]',e instanceof Error?e.message:'unexpected');return fail('فعلاً امکان تأیید شماره وجود ندارد.',503)}
}
