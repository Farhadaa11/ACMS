import Link from 'next/link';import {redirect} from 'next/navigation';import RubikaLink from '@/components/RubikaLink';import {getSession} from '@/lib/auth';
export const metadata={title:'اتصال روبیکا | ACMS',robots:{index:false,follow:false}};export const dynamic='force-dynamic';
export default async function Page(){const s=await getSession();if(!s)redirect('/login');
 return <main className="formPage"><div className="formTop"><Link href="/">صفحه اصلی</Link><b>اتصال حساب روبیکا</b><Link href={s.role==='CITIZEN'?'/account':'/super'}>بازگشت</Link></div><div className="container" style={{paddingTop:20}}><RubikaLink/></div></main>}
