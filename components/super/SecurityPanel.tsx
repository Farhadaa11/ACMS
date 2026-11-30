'use client';import {useEffect,useState} from 'react';import {api,dt,fa,Loading,Empty,Table} from './ui';
const KIND:Record<string,string>={BRUTE_FORCE:'حدس رمز (brute force)',FLOOD:'سیل درخواست (شاخص DDoS)',PROBING:'تلاش مکرر برای دسترسی غیرمجاز'};
const SEV:Record<string,string>={LOW:'کم',MEDIUM:'متوسط',HIGH:'زیاد'};
export default function SecurityPanel(){const [d,setD]=useState<any>(null);const [h,setH]=useState(24);const [err,setErr]=useState('');
 useEffect(()=>{setD(null);api('/api/admin/security?hours='+h).then(r=>r.ok?setD(r.d):(setErr(r.d?.error||'خطا'),setD({recent:[],indicators:[],summary:{total:0,byType:{},topIps:[]}})))},[h]);
 if(!d)return <Loading/>;
 return <div className="adminPanel">{err&&<p className="errorBox">{err}</p>}
  <div className="panelHead"><h3>پایش امنیتی</h3><select value={h} onChange={e=>setH(+e.target.value)} aria-label="بازهٔ زمانی"><option value={24}>۲۴ ساعت اخیر</option><option value={72}>۷۲ ساعت اخیر</option><option value={168}>۷ روز اخیر</option></select></div>
  <p>رویدادها: <b>{fa(d.summary.total)}</b> · حساب‌های قفل‌شده: <b>{fa(d.lockedAccounts)}</b> · حساب‌های دارای ورود ناموفق: <b>{fa(d.accountsWithFailures)}</b></p>
  <h4>شاخص‌های مشکوک</h4>{d.indicators.length===0?<Empty t="شاخص مشکوکی دیده نشد."/>:<Table><thead><tr><th>نوع</th><th>منبع</th><th>تعداد</th></tr></thead><tbody>{d.indicators.map((i:any,k:number)=><tr key={k}><td>{KIND[i.kind]||i.kind}</td><td dir="ltr">{i.subject}</td><td>{fa(i.count)}</td></tr>)}</tbody></Table>}
  <h4>IPهای پرتکرار</h4>{d.summary.topIps.length===0?<Empty/>:<Table><thead><tr><th>IP</th><th>تعداد (ورود ناموفق + محدودیت نرخ)</th></tr></thead><tbody>{d.summary.topIps.map((x:any)=><tr key={x.ip}><td dir="ltr">{x.ip}</td><td>{fa(x.count)}</td></tr>)}</tbody></Table>}
  <h4>رویدادهای اخیر</h4>{d.recent.length===0?<Empty/>:<Table><thead><tr><th>زمان</th><th>نوع</th><th>شدت</th><th>IP</th><th>مسیر</th><th>جزئیات</th></tr></thead><tbody>{d.recent.map((e:any)=><tr key={e.id}><td>{dt(e.createdAt)}</td><td dir="ltr">{e.type}</td><td>{SEV[e.severity]||e.severity}</td><td dir="ltr">{e.ip||'—'}</td><td dir="ltr">{e.path||'—'}</td><td dir="ltr" style={{whiteSpace:'normal',maxWidth:260}}>{e.detail||''}</td></tr>)}</tbody></Table>}
  {d.note&&<small>{d.note}</small>}</div>}
