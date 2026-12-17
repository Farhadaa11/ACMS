import {redirect} from 'next/navigation';
import {actor} from '@/lib/guard';import {db} from '@/lib/db';import {canOpen,homeFor} from '@/lib/role-home';
export const dynamic='force-dynamic';
// لایهٔ بخش با تغییر پارامتر (کد خدمت) دوباره اجرا می‌شود؛ مسئول یک بخش نمی‌تواند به بخش دیگر برود.
export default async function ServiceLayout({children,params}:{children:React.ReactNode;params:Promise<{code:string}>}){
 const {code}=await params;const a=await actor();if(!a)redirect('/login');
 const dept=a.departmentId?await db.department.findUnique({where:{id:a.departmentId},select:{code:true}}):null;
 if(!canOpen(a.role,'/dashboard/service/'+code,dept?.code))redirect(homeFor(a.role,dept?.code).split('#')[0]);
 return <>{children}</>}
