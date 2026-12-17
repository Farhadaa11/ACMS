'use client';import {useEffect,useState} from 'react';import Link from 'next/link';
const A:Record<string,[string,string][]>={PENDING_SCREENING:[['clear','تأیید تطبیق'],['hold','نگه‌داشتن'],['reject','رد']],ON_HOLD:[['clear','تأیید تطبیق'],['reject','رد']],SCREENED_CLEAR:[['approve','تأیید مالی'],['hold','نگه‌داشتن'],['reject','رد']],APPROVED:[['submit','ارسال به شریک']],SUBMITTED:[['complete','تکمیل']]};
const BADGE:Record<string,string>={COMPLETED:'bg-green-100 text-green-800',REJECTED:'bg-red-100 text-red-800',FAILED:'bg-red-100 text-red-800',CANCELLED:'bg-gray-100 text-gray-700',ON_HOLD:'bg-amber-100 text-amber-800'};
const btn='me-2 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-soft';
const sel='rounded-lg border border-line bg-white px-2 py-1.5 text-sm';
export default function Transfers(){const [rows,setRows]=useState<any[]|null>(null);const [e,setE]=useState('');const [r,setR]=useState({fromCur:'IRT',toCur:'AFN',rate:'',source:''});
 async function load(){const x=await fetch('/api/admin/transfers');if(!x.ok){setE('دسترسی مجاز نیست.');return}setRows(await x.json())}useEffect(()=>{load()},[]);
 async function act(id:string,action:string){const note=action==='reject'||action==='hold'?prompt('دلیل را بنویسید:')||undefined:undefined;const x=await fetch('/api/admin/transfers',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({id,action,note})});if(!x.ok)alert((await x.json()).error);load()}
 async function setRate(){const x=await fetch('/api/admin/transfers',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(r)});alert(x.ok?'ثبت شد':(await x.json()).error)}
 if(e)return <main dir="rtl" className="p-8 font-sans text-red-800">{e}</main>;if(!rows)return <main dir="rtl" className="p-8 font-sans">در حال بارگذاری…</main>;
 return <main dir="rtl" className="min-h-screen bg-soft font-sans text-ink"><div className="flex items-center justify-between bg-navy px-6 py-4 text-white"><Link href="/dashboard" className="text-sm opacity-80 hover:opacity-100">بازگشت</Link><b>انتقال‌های ارزی</b></div>
  <div className="mx-auto w-[min(1180px,calc(100%-40px))] space-y-4 py-6">
   <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-4 shadow-card"><b className="text-sm text-navy">ثبت نرخ:</b>
    <select className={sel} value={r.fromCur} onChange={x=>setR({...r,fromCur:x.target.value})}><option>IRT</option><option>AFN</option><option>USD</option></select><span>→</span>
    <select className={sel} value={r.toCur} onChange={x=>setR({...r,toCur:x.target.value})}><option>AFN</option><option>IRT</option><option>USD</option></select>
    <input className={sel+' w-36'} dir="ltr" placeholder="0.00100000" value={r.rate} onChange={x=>setR({...r,rate:x.target.value})}/><input className={sel} placeholder="منبع نرخ" value={r.source} onChange={x=>setR({...r,source:x.target.value})}/>
    <button className="rounded-lg bg-navy px-4 py-1.5 text-sm font-bold text-white hover:bg-brand" onClick={setRate}>ثبت</button></div>
   <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-card"><table className="w-full text-right text-sm"><thead className="bg-soft text-xs text-muted"><tr>{['کد','مسیر / مبلغ','گیرنده','شریک','وضعیت','اقدام'].map(h=><th key={h} className="p-3 font-semibold">{h}</th>)}</tr></thead>
    <tbody>{rows.length===0&&<tr><td colSpan={6} className="p-8 text-center text-muted">هنوز انتقالی ثبت نشده است.</td></tr>}{rows.map(t=>{const rc=(()=>{try{return JSON.parse(t.receiver)}catch{return{}}})();const sc=(()=>{try{return JSON.parse(t.screening).auto}catch{return null}})();
     return <tr key={t.id} className="border-t border-line align-top"><td className="p-3" dir="ltr">{t.ref}</td>
      <td className="p-3">{t.direction==='IR_TO_AF'?'ایران → افغانستان':'افغانستان → ایران'}<div className="text-xs text-muted" dir="ltr">{t.sendMinor} {t.sendCur} → {t.receiveMinor} {t.receiveCur}</div></td>
      <td className="p-3">{rc.name}<div className="text-xs text-muted">{rc.bank}</div></td><td className="p-3">{t.partner?.name||'—'}</td>
      <td className="p-3"><span className={'rounded-full px-2.5 py-1 text-xs font-semibold '+(BADGE[t.status]||'bg-blue-100 text-blue-800')}>{t.status}</span>
       {sc?.blocks?.length>0&&<div className="mt-1 text-[11px] text-red-700">{sc.blocks.join(' | ')}</div>}{sc?.warns?.length>0&&<div className="mt-1 text-[11px] text-amber-700">{sc.warns.join(' | ')}</div>}</td>
      <td className="p-3">{(A[t.status]||[]).map(([a,l])=><button key={a} className={btn} onClick={()=>act(t.id,a)}>{l}</button>)}</td></tr>})}</tbody></table></div></div></main>}
