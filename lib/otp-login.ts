import {db} from './db';
import {createSession,audit} from './auth';
import {activeLink,sendDirect} from './notifications/service';
import {genOtp,hashCode,codesMatch,pepper,normalizeOtp,OTP_TTL_MS,OTP_MAX_ATTEMPTS,OTP_REQUEST_LIMIT,OTP_TEXT} from './notifications/messenger-core';
import {sendLoginOtpEmail} from './notifications/email-otp';
// ورود دومرحله‌ای: ۱) رمز عبور ۲) کد یک‌بارمصرف روبیکا. تا تأیید کد، هیچ نشستی (کوکی) ساخته نمی‌شود.
export type OtpMode='off'|'optional'|'required';
export const otpMode=():OtpMode=>{const v=process.env.OTP_LOGIN_MODE;return v==='optional'||v==='required'?v:'off'};
const PURPOSE='LOGIN';

/** آیا این کاربر پس از رمز درست باید کد هم وارد کند؟ 'BLOCK' = الزام فعال ولی حساب متصل نیست. مدیر کل در حالت required بدون اتصال معاف است تا بتواند اولین اتصال را انجام دهد. */
export async function otpRequirement(user:{id:string;role:string}):Promise<'NONE'|'OTP'|'BLOCK'>{
 const mode=otpMode();if(mode==='off')return 'NONE';
 const linked=!!(await activeLink(user.id));
 if(linked)return 'OTP';
 if(mode==='required'&&user.role!=='SUPER_ADMIN')return 'BLOCK';
 return 'NONE'}

export async function startOtpChallenge(userId:string,ip:string|null,challengeId?:string):Promise<{ok:true;challengeId:string}|{ok:false;reason:'RATE'|'SEND_FAILED'}>{
 const since=new Date(Date.now()-OTP_REQUEST_LIMIT.windowMs);
 if(await db.oTPVerification.count({where:{userId,purpose:PURPOSE,createdAt:{gt:since}}})>=OTP_REQUEST_LIMIT.max)return{ok:false,reason:'RATE'};
 const code=genOtp();
 const row=await db.oTPVerification.create({data:{...(challengeId?{id:challengeId}:{}),userId,channel:'RUBIKA',purpose:PURPOSE,ipAddress:ip,codeHash:hashCode(code,PURPOSE,pepper()),expiresAt:new Date(Date.now()+OTP_TTL_MS)}});
 const r=await sendDirect(userId,OTP_TEXT(code),'OTP');
 if(!r.ok){await db.oTPVerification.delete({where:{id:row.id}}).catch(()=>{});return{ok:false,reason:'SEND_FAILED'}}
 return{ok:true,challengeId:row.id}}


/** Email OTP delivery; address comes from the user's verified account email, never from client input. */
export async function startEmailOtpChallenge(userId:string,email:string,ip:string|null,challengeId?:string):Promise<{ok:true;challengeId:string}|{ok:false;reason:'RATE'|'SEND_FAILED'}>{
  const normalized=email.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized))return{ok:false,reason:'SEND_FAILED'};
 const since=new Date(Date.now()-OTP_REQUEST_LIMIT.windowMs);
 if(await db.oTPVerification.count({where:{userId,purpose:PURPOSE,createdAt:{gt:since}}})>=OTP_REQUEST_LIMIT.max)return{ok:false,reason:'RATE'};
 const code=genOtp();const row=await db.oTPVerification.create({data:{...(challengeId?{id:challengeId}:{}),userId,channel:'EMAIL',purpose:PURPOSE,ipAddress:ip,codeHash:hashCode(code,PURPOSE,pepper()),expiresAt:new Date(Date.now()+OTP_TTL_MS)}});
 const r=await sendLoginOtpEmail(normalized,code);if(!r.ok){await db.oTPVerification.delete({where:{id:row.id}}).catch(()=>{});return{ok:false,reason:'SEND_FAILED'}}
 return{ok:true,challengeId:row.id}
}

/** اعتبارسنجی کد: انقضا ۵ دقیقه، یک‌بار مصرف، حداکثر ۵ تلاش (شمارش پیش از مقایسه تا حدس موازی ممکن نشود). */
export async function verifyOtpChallenge(challengeId:string,codeInput:string):Promise<string|null>{
 const code=normalizeOtp(codeInput);if(!/^\d{6}$/.test(code))return null;
 const row=await db.oTPVerification.findUnique({where:{id:challengeId}});
 if(!row||!row.userId||row.purpose!==PURPOSE||row.consumedAt||row.expiresAt<new Date()||row.attempts>=OTP_MAX_ATTEMPTS)return null;
 const bumped=await db.oTPVerification.updateMany({where:{id:row.id,consumedAt:null,attempts:{lt:OTP_MAX_ATTEMPTS}},data:{attempts:{increment:1}}});
 if(bumped.count!==1)return null;
 if(!codesMatch(hashCode(code,PURPOSE,pepper()),row.codeHash))return null;
 const used=await db.oTPVerification.updateMany({where:{id:row.id,consumedAt:null},data:{consumedAt:new Date()}});
 return used.count===1?row.userId:null}

export async function finishLogin(user:{id:string;username:string;fullName:string;role:string},method:string){
 await db.user.update({where:{id:user.id},data:{failedLogins:0,lockedUntil:null,lastLoginAt:new Date()}});
 await createSession({id:user.id,username:user.username,fullName:user.fullName,role:user.role});
 await audit(user.id,'LOGIN',method)}
