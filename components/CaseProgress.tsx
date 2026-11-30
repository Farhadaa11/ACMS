'use client';
import {useEffect,useState} from 'react';import Link from 'next/link';
type Owner={kind:string;department?:string|null;employee?:string|null};
type Stage={key:string;label:string;state:'DONE'|'CURRENT'|'TODO'|'BLOCKED';owner:Owner;note?:string};
const KIND:Record<string,string>={CITIZEN:'متقاضی',FINANCE:'امور مالی',DEPARTMENT:'بخش مربوطه',MANAGER:'مسئول بخش',ARCHIVE:'بایگانی',ISSUANCE:'صدور'};
const COLOR={DONE:'#1b5e20',CURRENT:'#0b57d0',BLOCKED:'#b3261e',TODO:'#9aa3ad'} as const;
const ICON={DONE:'✓',CURRENT:'●',BLOCKED:'!',TODO:'○'} as const;
/** حلقهٔ پیشرفت + مراحل کار: الان کجاست، دست کدام بخش و کدام کارمند. دادهٔ واقعی از /api/requests/progress. */
export default function CaseProgress({requestId,showPay}:{requestId:string;showPay?:boolean}){
 const [d,setD]=useState<any>(null);const [e,setE]=useState('');
 useEffect(()=>{let ok=true;fetch('/api/requests/progress?id='+encodeURIComponent(requestId),{cache:'no-store'}).then(async x=>{const j=await x.json();if(!ok)return;if(!x.ok)setE(j.error||'خطا');else setD(j)}).catch(()=>ok&&setE('دریافت مراحل ممکن نشد.'));return()=>{ok=false}},[requestId]);
 if(e)return <p className="errorBox">{e}</p>;if(!d)return <p>در حال بارگذاری مراحل…</p>;
 const R=34,C=2*Math.PI*R,off=C*(1-d.percent/100);
 return <section className="adminPanel" style={{marginBottom:20}} aria-label="مراحل پرونده">
  <div style={{display:'flex',gap:16,alignItems:'center',flexWrap:'wrap'}}>
   <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={'پیشرفت '+d.percent+' درصد'}><circle cx="44" cy="44" r={R} fill="none" stroke="#e3e8ee" strokeWidth="8"/><circle cx="44" cy="44" r={R} fill="none" stroke={d.rejected?COLOR.BLOCKED:COLOR.CURRENT} strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={off} transform="rotate(-90 44 44)"/><text x="44" y="49" textAnchor="middle" fontSize="18" fontWeight="700">{d.percent.toLocaleString('fa-IR')}٪</text></svg>
   <div><b>{d.serviceTitle}</b><div><small dir="ltr">{d.trackingCode}</small></div>{d.rejected&&<div className="errorBox">این پرونده رد شده است.</div>}</div>
  </div>
  <ol style={{listStyle:'none',padding:0,margin:'14px 0 0'}}>{(d.stages as Stage[]).map(s=><li key={s.key} style={{display:'flex',gap:10,padding:'8px 0',borderBottom:'1px solid #eef1f4',opacity:s.state==='TODO'?0.7:1}}>
   <span aria-hidden style={{width:24,height:24,borderRadius:12,background:COLOR[s.state],color:'#fff',display:'inline-flex',alignItems:'center',justifyContent:'center',flex:'none',fontSize:13}}>{ICON[s.state]}</span>
   <div><b>{s.label}</b>{s.state==='CURRENT'&&<span style={{color:COLOR.CURRENT}}> ← الان اینجاست</span>}
    <div><small>مسئول: {KIND[s.owner.kind]||s.owner.kind}{s.owner.department&&s.owner.kind!=='CITIZEN'&&s.owner.department!==KIND[s.owner.kind]?' — '+s.owner.department:''}{s.owner.employee?' — کارمند: '+s.owner.employee:''}</small></div>
    {s.note&&<div><small style={{color:s.state==='BLOCKED'?COLOR.BLOCKED:'#444'}}>{s.note}</small></div>}</div></li>)}</ol>
  {d.pdfs?.length>0&&<div style={{marginTop:12}}><b>فایل‌های قابل مشاهده/چاپ (PDF):</b><ul>{d.pdfs.map((p:any)=><li key={p.key}><a href={p.href} target="_blank" rel="noreferrer">{p.label}</a></li>)}</ul><small>در پنجرهٔ بازشده «چاپ ← ذخیره به PDF» را بزنید.</small></div>}
  {showPay&&<div style={{marginTop:12}}>{d.canProceedToPayment
   ?<Link className="btn primary" href="/pay">ارسال به بخش مربوطه (ادامه به پرداخت)</Link>
   :<><button className="btn" disabled aria-disabled>ارسال به بخش مربوطه</button><div><small className="fieldErr">تا کامل‌شدن مدارک زیر ارسال ممکن نیست: {d.missingDocs.map((m:any)=>m.label).join('، ')}</small></div></>}</div>}
 </section>}
