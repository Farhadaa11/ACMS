import {redirect} from 'next/navigation';import './super.css';import {actor} from '@/lib/guard';
export const metadata={title:'پنل مدیر کل | ACMS',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function SuperLayout({children}:{children:React.ReactNode}){const a=await actor();if(!a||a.role==='CITIZEN')redirect('/login');
 const anyNew=a.permissions.some(p=>['rate.view','tariff.view','design.manage','seo.manage','gallery.manage','users.manage','audit.view','security.manage','branch.view','it.manage','messenger.manage'].includes(p));if(!anyNew)redirect('/dashboard');return <>{children}</>}
