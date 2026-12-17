import {redirect} from 'next/navigation';
import {actor} from '@/lib/guard';import {db} from '@/lib/db';import {homeFor} from '@/lib/role-home';import {nationalityOf} from '@/lib/portal-guard';
export const dynamic='force-dynamic';
/** Visa Portal فقط برای شهروند غیرافغان. افغان به پورتال خودش و کارمند به صفحهٔ نقش خودش می‌رود؛ این فقط راحتی UI است و امنیت واقعی در API (/api/requests و guardها) اعمال می‌شود. */
export default async function VisaLayout({children}:{children:React.ReactNode}){
 const a=await actor();if(!a)redirect('/login');
 if(a.role!=='CITIZEN'){const dept=a.departmentId?await db.department.findUnique({where:{id:a.departmentId},select:{code:true}}):null;redirect(homeFor(a.role,dept?.code).split('#')[0])}
 if((await nationalityOf(a.id))==='AF')redirect('/account');
 return <>{children}</>}
