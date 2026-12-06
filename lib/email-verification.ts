import {createHash,createHmac,randomInt} from 'crypto';
import {db} from './db';
import {sendNotificationEmail} from './notifications/email-otp';

export const EMAIL_VERIFY_PURPOSE='EMAIL_VERIFY';
export const EMAIL_VERIFY_TTL_MS=10*60_000;
export const EMAIL_VERIFY_MAX_ATTEMPTS=5;
export const EMAIL_VERIFY_REQUEST_LIMIT={max:3,windowMs:15*60_000};

export const normalizeEmail=(value:unknown)=>String(value??'').trim().toLowerCase().slice(0,254);
export const emailHash=(email:string,pepper:string)=>createHmac('sha256',pepper).update(`ACMS_EMAIL_VERIFY:v1:${normalizeEmail(email)}`).digest('hex');
export const verificationPepper=()=>{const v=process.env.OTP_PEPPER;if(!v||Buffer.byteLength(v,'utf8')<32)throw new Error('EMAIL_VERIFICATION_PEPPER_MISSING');return v};
export const generateEmailCode=()=>String(randomInt(0,1_000_000)).padStart(6,'0');
export const maskEmail=(email:string)=>{const [local,domain]=normalizeEmail(email).split('@');if(!local||!domain)return '***';return `${local.slice(0,1)}${'*'.repeat(Math.max(3,local.length-1))}@${domain}`};

export async function startEmailVerification(email:string,ip:string|null){
 const normalized=normalizeEmail(email);
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized))return{ok:false as const,reason:'INVALID_EMAIL' as const};
 const pepper=verificationPepper();
 const hash=emailHash(normalized,pepper);
 const since=new Date(Date.now()-EMAIL_VERIFY_REQUEST_LIMIT.windowMs);
 const recent=await db.oTPVerification.count({where:{phoneHash:hash,purpose:EMAIL_VERIFY_PURPOSE,createdAt:{gt:since}}});
 if(recent>=EMAIL_VERIFY_REQUEST_LIMIT.max)return{ok:false as const,reason:'RATE' as const};
 await db.oTPVerification.updateMany({where:{phoneHash:hash,purpose:EMAIL_VERIFY_PURPOSE,consumedAt:null},data:{consumedAt:new Date()}});
 const code=generateEmailCode();
 const row=await db.oTPVerification.create({data:{channel:'EMAIL',purpose:EMAIL_VERIFY_PURPOSE,ipAddress:ip,phoneHash:hash,codeHash:createHmac('sha256',pepper).update(`EMAIL_VERIFY:${code}`).digest('hex'),expiresAt:new Date(Date.now()+EMAIL_VERIFY_TTL_MS)}});
 const sent=await sendNotificationEmail(normalized,'ACMS — تأیید ایمیل','کد تأیید ایمیل شما: '+code+'\nاعتبار کد: ۱۰ دقیقه.');
 if(!sent.ok){await db.oTPVerification.updateMany({where:{id:row.id,consumedAt:null},data:{consumedAt:new Date()}});return{ok:false as const,reason:'SEND_FAILED' as const}};
 return{ok:true as const,challengeId:row.id,expiresInSeconds:EMAIL_VERIFY_TTL_MS/1000,maskedEmail:maskEmail(normalized)};
}

export async function verifyEmailChallenge(challengeId:string,email:string,code:string){
 const normalized=normalizeEmail(email);
 if(!/^\d{6}$/.test(code))return null;
 const pepper=verificationPepper();
 const hash=emailHash(normalized,pepper);
 const row=await db.oTPVerification.findUnique({where:{id:challengeId}});
 if(!row||row.purpose!==EMAIL_VERIFY_PURPOSE||row.channel!=='EMAIL'||row.phoneHash!==hash||row.consumedAt||row.expiresAt<new Date()||row.attempts>=EMAIL_VERIFY_MAX_ATTEMPTS)return null;
 const bumped=await db.oTPVerification.updateMany({where:{id:row.id,consumedAt:null,attempts:{lt:EMAIL_VERIFY_MAX_ATTEMPTS}},data:{attempts:{increment:1}}});
 if(bumped.count!==1)return null;
 const expected=createHmac('sha256',pepper).update(`EMAIL_VERIFY:${code}`).digest();
 const actual=Buffer.from(row.codeHash,'hex');
 if(actual.length!==expected.length||!actual.equals(expected))return null;
 const used=await db.oTPVerification.updateMany({where:{id:row.id,consumedAt:null,expiresAt:{gt:new Date()}},data:{consumedAt:new Date()}});
 return used.count===1?normalized:null;
}
