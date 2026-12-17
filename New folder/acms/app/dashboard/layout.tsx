import {redirect} from 'next/navigation';import {headers} from 'next/headers';
import {actor} from '@/lib/guard';import {db} from '@/lib/db';import {canOpen,homeFor} from '@/lib/role-home';
export const dynamic='force-dynamic';
// هر نقش فقط صفحهٔ خودش را می‌بیند؛ بقیه به صفحهٔ مربوط به نقش خود هدایت می‌شوند. (APIها جداگانه دامنهٔ دید را اعمال می‌کنند.)
export default async function DashboardLayout({children}:{children:React.ReactNode}){
 const a=await actor();if(!a)redirect('/login');
 const dept=a.departmentId?await db.department.findUnique({where:{id:a.departmentId},select:{code:true}}):null;
 const h=await headers();const path=h.get('x-pathname')||'/dashboard';
 if(!canOpen(a.role,path,dept?.code))redirect(homeFor(a.role,dept?.code).split('#')[0]);
 return <>{children}</>}
