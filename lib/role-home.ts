// نگاشت نقش ← صفحهٔ اختصاصی؛ هستهٔ خالص (بدون دیتابیس) تا هم سرور و هم کلاینت و هم تست از آن استفاده کنند.
import {SECTION_ROLE_DEPT,isSectionRole} from './rbac-core';

export const ROLE_LABEL_FA:Record<string,string>={
 SUPER_ADMIN:'مدیر کل سامانه',IT_ADMIN:'مدیر فناوری اطلاعات',CONSULAR_ADMIN:'مدیر کنسولگری',DEPT_MANAGER:'مدیر بخش',OFFICER:'کارمند بخش',
 PASSPORT_OFFICER:'مسئول پاسپورت',MEDIA_OFFICER:'مسئول تصاویر و ویدئو',MARRIAGE_OFFICER:'مسئول اسناد ازدواج',STUDENT_OFFICER:'مسئول امور دانشجویی',
 DOCUMENTS_OFFICER:'مسئول اسناد و مدارک',FINANCE:'مسئول مالی',SUPPORT_OFFICER:'مسئول پشتیبانی',CITIZEN:'شهروند'};

/** کد بخشی که این نقش به آن بسته است (نقش‌های تخصصی ثابت؛ مدیر/کارمند بخش از دیتابیس). */
export function deptOf(role:string,deptCode?:string|null):string|null{
 if(isSectionRole(role))return SECTION_ROLE_DEPT[role];
 if(role==='DEPT_MANAGER'||role==='OFFICER')return deptCode||null;
 return null}

/** صفحهٔ خانهٔ هر نقش پس از ورود موفق. */
export function homeFor(role:string,deptCode?:string|null):string{
 switch(role){
  case 'CITIZEN':return '/account';
  case 'SUPER_ADMIN':case 'IT_ADMIN':return '/super';
  case 'CONSULAR_ADMIN':return '/dashboard';
  case 'FINANCE':return '/dashboard#payments';
  case 'SUPPORT_OFFICER':return '/dashboard#complaints';
  default:{const d=deptOf(role,deptCode);return d?'/dashboard/service/'+encodeURIComponent(d):'/dashboard'}}}

const path=(p:string)=>p.split('?')[0].split('#')[0].replace(/\/+$/,'')||'/';

/** آیا این نقش مجاز است این مسیر پنل را باز کند؟ (برای /account و /dashboard…) مسیرهای دیگر همیشه true. */
export function canOpen(role:string,pathname:string,deptCode?:string|null):boolean{
 const p=path(pathname);
 if(p==='/account'||p.startsWith('/account/')||p==='/visa'||p.startsWith('/visa/'))return role==='CITIZEN';
 if(p==='/dashboard'){
  if(role==='CITIZEN'||role==='IT_ADMIN')return false;
  const d=deptOf(role,deptCode);if(d)return false; // کارمند/مسئول بخش مستقیم به داشبورد بخش خودش می‌رود
  if(role==='DEPT_MANAGER'||role==='OFFICER'||isSectionRole(role))return true; // بدون بخش معتبر: حلقهٔ ریدایرکت نساز
  return true}
 if(p.startsWith('/dashboard/service/')){
  const code=decodeURIComponent(p.slice('/dashboard/service/'.length).split('/')[0]);
  if(role==='SUPER_ADMIN'||role==='CONSULAR_ADMIN')return true;
  const d=deptOf(role,deptCode);return !!d&&d===code}
 if(p.startsWith('/dashboard'))return role!=='CITIZEN';
 return true}
