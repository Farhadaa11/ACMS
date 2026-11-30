import {NextResponse} from 'next/server';import {db} from './db';import {getSession} from './auth';import {effectivePermissions,type Perm} from './rbac-core';import {tempPasswordStatus} from './biometric-access-core';
export type Actor={id:string;username:string;role:string;permissions:Perm[];consulateId:string|null;departmentId:string|null};
/** مجوز را در سرور و با خواندن نقش/مجوز تازه از دیتابیس بررسی می‌کند (نه از توکن). کاربر غیرفعال همیشه رد می‌شود. */
export async function actor():Promise<Actor|null>{
 const s=await getSession();if(!s||s.channel==='mobile')return null;
 const u=await db.user.findUnique({where:{id:s.id},select:{id:true,username:true,role:true,permissions:true,active:true,consulateId:true,departmentId:true,mustChangePassword:true,tempPasswordExpiresAt:true}});
 if(!u||!u.active)return null;
 /* رمز موقت: تا تغییر رمز هیچ عملیات مدیریتی مجاز نیست (فقط /api/account/password و /change-password) */
 if(tempPasswordStatus(u,new Date())!=='OK')return null;
 return{id:u.id,username:u.username,role:u.role,permissions:effectivePermissions(u.role,u.permissions),consulateId:u.consulateId,departmentId:u.departmentId}}
export async function requirePerm(p:Perm):Promise<Actor|null>{const a=await actor();return a&&a.permissions.includes(p)?a:null}
export const forbidden=()=>NextResponse.json({error:'دسترسی مجاز نیست.'},{status:403});
export const badInput=(m='اطلاعات نامعتبر است.')=>NextResponse.json({error:m},{status:400});
export const tooMany=(s:number)=>NextResponse.json({error:'تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.'},{status:429,headers:{'retry-after':String(s)}});
