import {redirect} from 'next/navigation';
import {actor} from '@/lib/guard';import {db} from '@/lib/db';import {canOpen,homeFor} from '@/lib/role-home';import {nationalityOf} from '@/lib/portal-guard';
export const dynamic='force-dynamic';
export default async function AccountLayout({children}:{children:React.ReactNode}){
 const a=await actor();if(!a)redirect('/login');
 if(!canOpen(a.role,'/account')){const dept=a.departmentId?await db.department.findUnique({where:{id:a.departmentId},select:{code:true}}):null;redirect(homeFor(a.role,dept?.code).split('#')[0])}
 if(a.role==='CITIZEN'&&(await nationalityOf(a.id))!=='AF'&&(await nationalityOf(a.id))!==null)redirect('/visa');
 return <>{children}</>}
