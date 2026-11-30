import {db} from './db';import type {SessionUser} from './auth';
import {effectivePermissions,roleScope,type Perm} from './rbac-core';
export const FINAL_STATUSES=['MANAGER_APPROVED','COMPLETED','READY_FOR_PICKUP']; // نیازمند مجوز case.approve
// کنترل دسترسی مبتنی بر نقش + بخش + شعبه. تنها نقطه‌ی تعیین دامنه‌ی دیدِ پرونده‌ها.
// همیشه نقش/شعبه/بخش را تازه از دیتابیس می‌خواند (نه از توکن).
export async function requestScope(s:SessionUser){
 const u=await db.user.findUnique({where:{id:s.id},select:{role:true,departmentId:true,consulateId:true,active:true,permissions:true}});
 if(!u||!u.active)return null;
 const perms=effectivePermissions(u.role,u.permissions);const where:any={};const base={role:u.role,perms,consulateId:u.consulateId};
 switch(roleScope(u.role,u.consulateId)){
  case 'GLOBAL':return {where,...base};
  case 'BRANCH':if(!u.consulateId)return null;where.consulateId=u.consulateId;return {where,...base};
  case 'DEPARTMENT':// بخش و شعبه هر دو الزامی‌اند؛ نبودِ هرکدام = هیچ پرونده‌ای دیده نمی‌شود (fail-closed)
   if(!u.departmentId||!u.consulateId)return null;where.service={departmentId:u.departmentId};where.consulateId=u.consulateId;return {where,...base};
  default:return null}}

/** مجوز مؤثر کاربر را تازه از دیتابیس بررسی می‌کند. */
export async function hasPerm(s:SessionUser,p:Perm){
 const u=await db.user.findUnique({where:{id:s.id},select:{role:true,permissions:true,active:true}});
 return !!u&&u.active&&effectivePermissions(u.role,u.permissions).includes(p)}

// پرونده‌ای که این کاربر مجاز به دیدن آن است (شهروند: فقط پرونده‌ی خودش؛ کارمند: بر اساس بخش/شعبه؛ مالی/IT/پشتیبانی: هرگز مدارک را نمی‌بیند)
export async function accessibleRequest(s:SessionUser,requestId:string){
 if(s.role==='CITIZEN')return db.consularRequest.findFirst({where:{id:requestId,userId:s.id}});
 const sc=await requestScope(s);if(!sc||sc.role==='FINANCE')return null;
 // بخش‌ها (کارمند/مدیر بخش) فقط پس از تأیید مالی پرونده و مدارک را می‌بینند؛ خدمات رایگان (fee≤0) هرگز «PAID» نمی‌شوند و باید دیده شوند؛ مدیران ارشد و مالی مستثنی‌اند.
 const paidOnly=['SUPER_ADMIN','CONSULAR_ADMIN'].includes(sc.role)?{}:{OR:[{paymentStatus:'PAID'},{service:{fee:{lte:0}}}]};return db.consularRequest.findFirst({where:{id:requestId,...sc.where,...paidOnly}})}

/** مخصوص مدارک: مثل accessibleRequest، ولی «مالی» هم (در دامنهٔ خودش) پرونده را باز می‌کند؛ دیدن فقط برای دسته‌های مجاز مالی است (categoryVisibleTo) و باید در مسیر فراخوان اعمال شود. */
export async function accessibleRequestForDocs(s:SessionUser,requestId:string){
 if(s.role!=='FINANCE')return accessibleRequest(s,requestId);
 const sc=await requestScope(s);if(!sc||sc.role!=='FINANCE')return null;return db.consularRequest.findFirst({where:{id:requestId,...sc.where}})}
