import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {actor,forbidden,badInput} from '@/lib/guard';import {canManageTarget} from '@/lib/rbac-core';import {stripSecrets} from '@/lib/biometric-access-core';
export const dynamic='force-dynamic';
// وضعیت احراز هویت + تاریخچهٔ ورود و رویدادهای امنیتی یک کارمند. فقط ابرداده؛ هرگز رمز، الگوی چهره یا عکس.
// مجاز: مدیر کل، مدیر شعبه (کارکنان شعبهٔ خود)، و IT با it.logs.
const LOGIN_ACTIONS=['LOGIN','PASSWORD_CHANGED','PASSWORD_RESET','USER_UNLOCKED','FACE_ENROLLED','OTP_SEND_RATE','OTP_SEND_SEND_FAILED','BIOMETRIC_PHOTO_VIEWED','BIOMETRIC_PHOTO_DENIED'];
export async function GET(req:NextRequest){
 const a=await actor();if(!a||a.role==='CITIZEN')return forbidden();
 const id=req.nextUrl.searchParams.get('userId')||'';if(!id)return badInput();
 const t=await db.user.findUnique({where:{id},select:{id:true,username:true,fullName:true,role:true,active:true,consulateId:true,lastLoginAt:true,failedLogins:true,lockedUntil:true,mustChangePassword:true,tempPasswordExpiresAt:true,faceProfile:{select:{consentAt:true,enrolledBy:true,modelVersion:true}}}});
 if(!t||t.role==='CITIZEN')return forbidden();
 const allowed=a.role==='SUPER_ADMIN'||(a.permissions.includes('staff.manage')&&canManageTarget({id:a.id,role:a.role,consulateId:a.consulateId},t,'staff'))||(a.permissions.includes('it.logs')&&t.role!=='SUPER_ADMIN');
 if(!allowed)return forbidden();
 const [audits,events]=await Promise.all([
  db.auditLog.findMany({where:{OR:[{userId:t.id,action:{in:LOGIN_ACTIONS}},{target:t.id,action:{in:LOGIN_ACTIONS}},{target:t.username,action:'FACE_ENROLLED'}]},orderBy:{createdAt:'desc'},take:50,select:{action:true,createdAt:true,ipAddress:true,userId:true}}),
  db.securityEvent.findMany({where:{userId:t.id},orderBy:{createdAt:'desc'},take:50,select:{type:true,severity:true,ip:true,path:true,createdAt:true}})]);
 const {faceProfile,...u}=t;
 return NextResponse.json(stripSecrets({user:u,biometric:{enrolled:!!faceProfile,consentAt:faceProfile?.consentAt??null,modelVersion:faceProfile?.modelVersion??null},logins:audits,securityEvents:events}))}
