// پس از تأیید عوامل اول (رمز و در صورت نیاز کد روبیکا): تأیید چهرهٔ زنده در برابر عکس ۳×۴؛ سپس نشست و ریدایرکت بر اساس نقش.
import {randomBytes} from 'crypto';
import {db} from './db';
import {finishLogin} from './otp-login';
import {newSpec,FACE_TTL_MS,FACE_MAX_ATTEMPTS,ABS_MAX_MS} from './face/challenge-session';
import {mfaRequirement,signStepToken} from './mfa';
import {homeFor} from './role-home';import {portalHome,normalizeNationality} from './portal-core';

export type FaceMode='off'|'optional'|'required';
/** off = غیرفعال؛ optional = فقط کسانی که چهره ثبت‌شده دارند؛ required = همه (مدیر کل بدون چهرهٔ ثبت‌شده معاف است تا قفل نشود). */
export const faceMode=():FaceMode=>{const v=process.env.FACE_LOGIN_MODE;return v==='optional'||v==='required'?v:'off'};
export {FACE_TTL_MS,FACE_MAX_ATTEMPTS,ABS_MAX_MS};

export async function faceRequirement(user:{id:string;role:string}):Promise<'NONE'|'VERIFY'|'BLOCK'>{
 const m=faceMode();if(m==='off')return 'NONE';
 const has=!!(await db.faceProfile.findUnique({where:{userId:user.id},select:{id:true}}));
 if(has)return 'VERIFY';
 if(m==='required'&&user.role!=='SUPER_ADMIN')return 'BLOCK';
 return 'NONE'}

/** چالش تازه: شناسهٔ تصادفی ۱۴۴بیتی و یک‌بارمصرف؛ ترتیب جهت‌ها و کد صوتی تصادفی. */
export async function newChallenge(purpose:'LOGIN'|'REGISTER'|'FAMILY_VERIFY',userId:string|null,ip:string|null,method='PASSWORD',familyMemberId:string|null=null){
 const spec=newSpec({now:Date.now()});
 const row=await db.faceChallenge.create({data:{id:randomBytes(18).toString('base64url'),purpose,userId,familyMemberId,steps:JSON.stringify(spec.steps),voiceCode:spec.voiceCode,method,ipAddress:ip,expiresAt:spec.expiresAt}});
 if(Math.random()<0.02)await db.faceChallenge.deleteMany({where:{expiresAt:{lt:new Date(Date.now()-86_400_000)}}}).catch(()=>{});
 return{id:row.id,steps:spec.steps,voiceCode:spec.voiceCode,expiresAt:spec.expiresAt.toISOString()}}

export async function homeOf(user:{id?:string;role:string;departmentId?:string|null}){
 if(user.id){const f=await db.user.findUnique({where:{id:user.id},select:{mustChangePassword:true}});if(f?.mustChangePassword)return '/change-password'}// رمز موقت: فقط صفحهٔ تغییر رمز
 const dept=user.departmentId?await db.department.findUnique({where:{id:user.departmentId},select:{code:true}}):null;
 if(user.role==='CITIZEN'){const p=await db.applicantProfile.findUnique({where:{userId:(user as any).id},select:{nationality:true}});return portalHome(normalizeNationality(p?.nationality))}
 return homeFor(user.role,dept?.code)}

type U={id:string;username:string;fullName:string;role:string;departmentId?:string|null};
/**
 * ترتیب عوامل: رمز ← (کد روبیکا) ← MFA کارکنان ← (چهرهٔ زنده) ← نشست.
 * `mfaDone` فقط توسط مسیرهای تأیید MFA/ثبت‌نام MFA (پس از موفقیت) true می‌شود.
 */
export async function afterFactors(user:U,ip:string|null,method:string,mfaDone=false):Promise<{code:number;body:any}>{
 if(!mfaDone){
  const fresh=await db.user.findUnique({where:{id:user.id},select:{role:true,mfaEnabledAt:true}});
  const m=mfaRequirement({role:fresh?.role??user.role,mfaEnabledAt:fresh?.mfaEnabledAt??null});
  if(m==='VERIFY')return{code:200,body:{ok:true,mfaRequired:true,challenge:await signStepToken('mfa',user.id,method)}};
  if(m==='ENROLL')return{code:200,body:{ok:true,mfaEnrollRequired:true,enrollToken:await signStepToken('mfa-enroll',user.id,method)}};
 }
  // WebAuthn requirement: if user has a registered passkey, require passkey assertion (does not bypass MFA or face).
  const hasPasskey = !!(await db.webAuthnCredential.findFirst({ where: { userId: user.id, revokedAt: null }, select: { id: true } }));
  if (hasPasskey) {
    const ch = await (await import('./webauthn/core')).generateChallenge();
    const row = await (await import('./webauthn/core')).storeChallenge({ userId: user.id, type: 'authentication', challenge: ch, ipAddress: ip });
    return { code: 200, body: { ok: true, webauthnRequired: true, challengeId: row.id, challenge: ch } };
  }
  const need=await faceRequirement(user);
  if(need==='BLOCK')return{code:403,body:{error:'برای ورود باید عکس ۳×۴ شما در سامانه ثبت شده باشد. با مدیر شعبه یا مدیر سامانه تماس بگیرید.'}};
  if(need==='VERIFY'){const c=await newChallenge('LOGIN',user.id,ip,method);return{code:200,body:{ok:true,faceRequired:true,challengeId:c.id,steps:c.steps,voiceCode:c.voiceCode,expiresAt:c.expiresAt}}}
  await finishLogin(user,method);return{code:200,body:{ok:true,role:user.role,redirect:await homeOf(user)}}}
