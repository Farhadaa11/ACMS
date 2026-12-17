// نگهبان‌های تابعیت (هستهٔ بدون وابستگی مستقیم به دیتابیس/نشست؛ برای آزمون). تابعیت فقط از پروفایل ذخیره‌شده خوانده می‌شود.
import {normalizeNationality,type Nationality} from './portal-core';
export function makeGuards<S extends {id:string;role:string}>(
 getSession:()=>Promise<S|null>,
 findProfile:(userId:string)=>Promise<{nationality?:string|null}|null>,
){
 const nationalityOf=async(userId:string):Promise<Nationality|null>=>{const p=await findProfile(userId);return normalizeNationality(p?.nationality)};
 /** فقط شهروند افغان؛ غیرافغان همان‌جا رد می‌شود (مثل نبودن نشست). */
 const requireAfghanCitizen=async()=>{const s=await getSession();if(!s||s.role!=='CITIZEN')return null;return (await nationalityOf(s.id))==='AF'?s:null};
 /** فقط شهروند غیرافغان (Visa Portal). */
 const requireVisaCitizen=async()=>{const s=await getSession();if(!s||s.role!=='CITIZEN')return null;const n=await nationalityOf(s.id);return n&&n!=='AF'?s:null};
 return {nationalityOf,requireAfghanCitizen,requireVisaCitizen};
}
