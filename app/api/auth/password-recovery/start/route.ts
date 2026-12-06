import {NextRequest, NextResponse} from 'next/server';
import {z} from 'zod';
import {randomBytes} from 'crypto';
import {db} from '@/lib/db';
import {audit} from '@/lib/auth';
import {clientIp} from '@/lib/ratelimit';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {sendPasswordRecoveryEmail} from '@/lib/notifications/password-recovery';
import {sendPasswordRecoverySms} from '@/lib/notifications/password-recovery';
import {RECOVERY_GENERIC_MESSAGE, RECOVERY_OTP_PURPOSE, RECOVERY_OTP_TTL_MS, RECOVERY_REQUEST_LIMIT, identifierHash, normalizeIdentifier, generateRecoveryCode, recoveryHash, contactHash} from '@/lib/password-recovery-core';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const schema=z.object({identifier:z.string().trim().min(3).max(128),channel:z.enum(['EMAIL','SMS'])});
const generic=(challengeId=`c${randomBytes(12).toString('hex')}`)=>NextResponse.json({ok:true,message:RECOVERY_GENERIC_MESSAGE,challengeId});
const error=(message:string,status:number,headers?:Record<string,string>)=>NextResponse.json({error:message},{status,headers});
const recoveryPepper=()=>process.env.PASSWORD_RECOVERY_PEPPER||process.env.OTP_PEPPER;

export async function POST(req:NextRequest){
 const ip=clientIp(req);
 const byIp=await rateLimitShared(`pwrec-ip:${ip}`,10,15*60_000);
 if(!byIp.ok)return error('درخواست‌های بازیابی بیش از حد مجاز است. بعداً دوباره تلاش کنید.',429,{'retry-after':String(byIp.retryAfter)});
 const body=await req.json().catch(()=>null);const parsed=schema.safeParse(body);
 if(!parsed.success)return error('اطلاعات درخواست معتبر نیست.',400);
 const identifier=normalizeIdentifier(parsed.data.identifier);const channel=parsed.data.channel;
 const byIdentifier=await rateLimitShared(`pwrec-ident:${identifierHash(identifier)}`,5,15*60_000);
 if(!byIdentifier.ok)return generic();
 try{
  const secret=recoveryPepper();if(!secret||Buffer.byteLength(secret)<32)return error('سرویس بازیابی رمز در سرور پیکربندی نشده است.',503);
  const user=await db.user.findFirst({where:{active:true,role:'CITIZEN',OR:[{username:identifier},{email:identifier}]},select:{id:true,username:true,email:true,emailVerifiedAt:true,phone:true,phoneVerifiedAt:true}});
  if(!user)return generic();
  const recipient=channel==='EMAIL'?(user.emailVerifiedAt&&user.email?user.email:null):(user.phoneVerifiedAt&&user.phone?user.phone:null);
  if(!recipient)return generic();
  const since=new Date(Date.now()-RECOVERY_REQUEST_LIMIT.windowMs);
  const recent=await db.oTPVerification.count({where:{userId:user.id,purpose:RECOVERY_OTP_PURPOSE,createdAt:{gt:since}}});
  if(recent>=RECOVERY_REQUEST_LIMIT.max)return generic();
  await db.oTPVerification.updateMany({where:{userId:user.id,purpose:RECOVERY_OTP_PURPOSE,channel,consumedAt:null},data:{consumedAt:new Date()}});
  const code=generateRecoveryCode();
  const row=await db.oTPVerification.create({data:{userId:user.id,channel,purpose:RECOVERY_OTP_PURPOSE,ipAddress:ip,phoneHash:channel==='SMS'?contactHash(recipient,secret):contactHash(recipient,secret),codeHash:recoveryHash(code,RECOVERY_OTP_PURPOSE,secret),expiresAt:new Date(Date.now()+RECOVERY_OTP_TTL_MS)}});
  const delivered=channel==='EMAIL'?await sendPasswordRecoveryEmail(recipient,code):await sendPasswordRecoverySms(recipient,code);
  if(!delivered.ok){await db.oTPVerification.updateMany({where:{id:row.id,consumedAt:null},data:{consumedAt:new Date()}});return generic();}
  await audit(user.id,'PASSWORD_RECOVERY_REQUESTED',channel,'Recovery OTP issued via verified contact channel.').catch(()=>{});
  return generic(row.id);
 }catch(e){console.error('[password-recovery:start]',e instanceof Error?e.message:'unexpected');return error('فعلاً امکان درخواست بازیابی رمز وجود ندارد. بعداً تلاش کنید.',503)}
}
