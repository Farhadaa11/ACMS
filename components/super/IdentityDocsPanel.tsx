'use client';
import {useEffect,useState} from 'react';
const LABEL:Record<string,string>={TAZKIRA:'تذکره',PASSPORT:'پاسپورت',AMAYESH:'کارت آمایش',IRAN_NATIONAL_ID:'کارت ملی ایران'};
const NAT:Record<string,string>={AF:'افغانستان',IR:'ایران',OTHER:'سایر کشورها'};
const ST:Record<string,string>={PENDING:'در انتظار بررسی',APPROVED:'تأیید شده',REJECTED:'رد شده',NEEDS_CORRECTION:'نیازمند اصلاح'};
/** صف بررسی مدارک هویتی شهروندان: مشاهدهٔ فایل (با ثبت در Audit)، تأیید، رد یا درخواست اصلاح با توضیح. */
export default function IdentityDocsPanel(){
 const [rows,setRows]=useState<any[]>([]);const [busy,setBusy]=useState(false);const [msg,setMsg]=useState('');const [err,setErr]=useState('');const [notes,setNotes]=useState<Record<string,string>>({});const [open,setOpen]=useState<Record<string,boolean>>({});
 async function load(){setBusy(true);const r=await fetch('/api/admin/identity-docs',{cache:'no-store'});const j=await r.json().catch(()=>null);setRows(r.ok&&Array.isArray(j)?j:[]);if(!r.ok)setErr(j?.error||'دریافت مدارک ناموفق بود.');setBusy(false)}
 useEffect(()=>{load()},[]);
 async function decide(documentId:string,decision:string){setMsg('');setErr('');const r=await fetch('/api/admin/identity-docs',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({documentId,decision,note:notes[documentId]||''})});const j=await r.json().catch(()=>null);if(r.ok){setMsg('تصمیم بررسی ثبت شد.');load()}else setErr(j?.error||'خطا')}
 return <section className="adminPanel" style={{marginTop:18}}><div className="panelHead"><div><h3>بررسی مدارک هویتی شهروندان</h3><p>مدارک در انتظار بررسی؛ رد یا درخواست اصلاح نیازمند توضیح است. تا تأیید یا بارگذاری مدرک قابل‌قبول، شهروند غیرافغان نمی‌تواند درخواست ویزا ثبت کند.</p></div><button onClick={load} disabled={busy}>بروزرسانی</button></div>
  {msg&&<p className="successMsg">{msg}</p>}{err&&<p className="errorBox" role="alert">{err}</p>}
  {rows.length===0?<p className="noRows">{busy?'در حال بارگذاری…':'مدرکی در صف بررسی نیست.'}</p>:rows.map(u=><article key={u.id} style={{border:'1px solid #e1e7ef',borderRadius:12,padding:14,marginBottom:12}}>
   <b>{u.fullName}</b> <small dir="ltr">@{u.username}</small> — <small>تابعیت: {NAT[u.nationality]||'نامشخص'}{u.missing?.length>0?' · مدرک کم‌مانده: '+u.missing.length:''}</small>
    {u.documents.map((d:any)=><div key={d.id} style={{padding:'8px 0',borderTop:'1px solid #edf0f4'}}>
     <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
     <span style={{flex:1,minWidth:200}}>{LABEL[d.documentType]||d.documentType} ({d.side}) — {ST[d.reviewStatus]||d.reviewStatus} · اسکن: {d.scan} · OCR: {d.ocrStatus}{d.reviewNote?' · '+d.reviewNote:''}</span>
     <a href={`/api/admin/identity-docs/${d.id}`} target="_blank" rel="noreferrer">مشاهدهٔ فایل</a>
     {d.hasEnhanced&&<a href={`/api/admin/identity-docs/${d.id}?variant=enhanced`} target="_blank" rel="noreferrer">تصویر بهبودیافته</a>}
     {(d.ocr?.fields?.length>0||d.ocr?.comparisons?.length>0)&&<button type="button" onClick={()=>setOpen({...open,[d.id]:!open[d.id]})}>{open[d.id]?'بستن OCR':'جزئیات OCR'}</button>}
     {d.reviewStatus==='PENDING'&&<><input placeholder="توضیح (برای رد/اصلاح الزامی)" value={notes[d.id]||''} maxLength={500} onChange={e=>setNotes({...notes,[d.id]:e.target.value})} style={{minWidth:180}}/>
      <button onClick={()=>decide(d.id,'APPROVED')}>تأیید</button><button onClick={()=>decide(d.id,'NEEDS_CORRECTION')}>نیازمند اصلاح</button><button onClick={()=>decide(d.id,'REJECTED')}>رد</button></>}
     </div>
     {open[d.id]&&<div style={{marginTop:8,fontSize:12,background:'#f8fafc',border:'1px solid #e1e7ef',borderRadius:8,padding:10}}>
      <div>خوانایی: {d.ocr?.readability||'-'} · موتور: {d.ocrEngine||d.ocr?.engine||'-'}{d.ocr?.classification?` · نوع تشخیص: ${d.ocr.classification.category} (${Math.round((d.ocr.classification.confidence||0)*100)}%)`:''}</div>
      {d.ocr?.fields?.length>0&&<ul style={{margin:'6px 0',paddingInlineStart:18}}>{d.ocr.fields.map((f:any,i:number)=><li key={i}>{f.name}: <b>{f.value}</b> — اطمینان {Math.round((f.confidence||0)*100)}% ({f.source})</li>)}</ul>}
      {d.ocr?.comparisons?.length>0&&<ul style={{margin:'6px 0',paddingInlineStart:18}}>{d.ocr.comparisons.map((c:any)=><li key={c.field} style={{color:c.result==='MATCH'?'#167447':(c.result==='MISMATCH'||c.result==='EXPIRED')?'#b42318':'#8b6a36'}}>{c.labelFa}: {c.result} — {c.explanationFa}</li>)}</ul>}
      {d.ocr?.duplicateOfOtherAccount&&<p style={{color:'#b42318'}}>هشدار: همین تصویر با حساب دیگری هم بارگذاری شده است.</p>}
     </div>}
    </div>)}
  </article>)}</section>}
