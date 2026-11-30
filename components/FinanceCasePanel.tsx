'use client';
import {useState} from 'react';

const fa=(n:number)=>new Intl.NumberFormat('fa-IR').format(n);
const dt=(v:string)=>{try{return new Date(v).toLocaleString('fa-IR')}catch{return v}};
const unit=(c:string)=>c==='IRR'?'ریال':c==='IRT'?'تومان':c;
const PAY:Record<string,string>={PENDING:'در انتظار بررسی',VERIFIED:'تأیید درگاه',APPROVED:'تأیید شد',REJECTED:'رد شد',FAILED:'ناموفق'};
const INV:Record<string,string>={ISSUED:'صادر شده',PENDING_APPROVAL:'در انتظار تأیید',PAID:'پرداخت شده',VOID:'ابطال'};

/** دکمهٔ «پروندهٔ کامل» برای مالی: فرم درخواست، فاکتورها، پرداخت‌ها، همهٔ مدارک و عکس‌ها (از جمله عکس زندهٔ تأیید هویت). */
export default function FinanceCaseButton({requestId}:{requestId:string}){
 const [open,setOpen]=useState(false);const [d,setD]=useState<any>(null);const [err,setErr]=useState('');const [busy,setBusy]=useState(false);
 async function show(){setOpen(true);setErr('');if(d)return;setBusy(true);
  try{const r=await fetch('/api/admin/finance/case?id='+encodeURIComponent(requestId),{cache:'no-store'});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'بارگذاری پرونده ممکن نشد.');setD(j)}
  catch(e:any){setErr(e.message||'خطای شبکه.')}finally{setBusy(false)}}
 return <>
  <button type="button" className="btn" onClick={show}>پروندهٔ کامل</button>
  {open&&<div role="dialog" aria-modal="true" aria-label="پروندهٔ کامل" style={{position:'fixed',inset:0,zIndex:50,background:'rgba(0,0,0,.55)',display:'grid',placeItems:'center',padding:12}} onClick={e=>{if(e.target===e.currentTarget)setOpen(false)}}>
   <div style={{background:'var(--card,#fff)',color:'inherit',borderRadius:12,maxWidth:980,width:'100%',maxHeight:'92vh',overflow:'auto',padding:16}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center'}}><b>پروندهٔ کامل {d?.request?.trackingCode&&<span dir="ltr">· {d.request.trackingCode}</span>}</b><button type="button" className="btn" onClick={()=>setOpen(false)}>بستن</button></div>
    {busy&&<p>در حال بارگذاری…</p>}{err&&<div className="errorBox">{err}</div>}
    {d&&<>
     <section><h4>درخواست</h4>
      <p>{d.request.service.title} · متقاضی: {d.request.applicantName} · تلفن: <span dir="ltr">{d.request.phone}</span>{d.request.nationalIdMasked&&<> · شناسه: <span dir="ltr">{d.request.nationalIdMasked}</span></>}</p>
      <p>وضعیت: {d.request.status} · پرداخت: {d.request.paymentStatus} · شعبه/دفتر: {d.request.assignedOffice} · تاریخ ثبت: {dt(d.request.createdAt)}{d.request.notes&&<> · توضیحات: {d.request.notes}</>}</p>
      {d.form.length>0&&<div className="tableWrap"><table><tbody>{d.form.map((f:any)=><tr key={f.key}><th>{f.label}</th><td>{f.value}</td></tr>)}</tbody></table></div>}
     </section>
     <section><h4>فاکتور</h4>{d.invoices.length===0?<p>فاکتوری صادر نشده است.</p>:<div className="tableWrap"><table><thead><tr><th>شماره</th><th>وضعیت</th><th>مبلغ نهایی</th><th>تخفیف</th><th>صدور</th><th>اعتبار تا</th></tr></thead><tbody>{d.invoices.map((i:any)=><tr key={i.id}><td dir="ltr">{i.number}</td><td>{INV[i.status]||i.status}{i.voidReason&&' · '+i.voidReason}</td><td>{fa(i.convertedAmount)} {unit(i.convertedCurrency)}</td><td>{i.discountAmount?fa(i.discountAmount)+(i.discountReason?' · '+i.discountReason:''):'—'}</td><td>{dt(i.issuedAt)}</td><td>{dt(i.validUntil)}</td></tr>)}</tbody></table></div>}</section>
     <section><h4>پرداخت‌ها</h4>{d.payments.length===0?<p>پرداختی ثبت نشده است.</p>:<div className="tableWrap"><table><thead><tr><th>مرجع</th><th>مبلغ</th><th>وضعیت</th><th>تطبیق فیش</th></tr></thead><tbody>{d.payments.map((p:any)=><tr key={p.id}><td dir="ltr">{p.reference}</td><td>{fa(p.amount)} {unit(p.currency)}</td><td>{PAY[p.status]||p.status}{p.rejectReason&&' · '+p.rejectReason}</td><td><small>تاریخ {p.receiptDateMatch===true?'✓':p.receiptDateMatch===false?'✗':'؟'} · مبلغ {p.receiptAmountMatch===true?'✓':p.receiptAmountMatch===false?'✗':'؟'} · پیگیری {p.receiptTraceMatch===true?'✓':p.receiptTraceMatch===false?'✗':'؟'} · بانک {p.receiptBankMatch===true?'✓':p.receiptBankMatch===false?'✗':'؟'}</small></td></tr>)}</tbody></table></div>}</section>
     <section><h4>مدارک و عکس‌ها</h4>
      {d.faceCapture&&<p><b>عکس زندهٔ تأیید هویت:</b> {dt(d.faceCapture.createdAt)}</p>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(150px,1fr))',gap:10}}>{d.documents.map((x:any)=><figure key={x.id} style={{margin:0,border:x.category==='FACE_CAPTURE'?'2px solid #0b5d3b':'1px solid #ddd',borderRadius:8,padding:6}}>
       {x.isImage?<a href={x.viewUrl} target="_blank" rel="noreferrer"><img src={x.viewUrl} alt={x.categoryLabel} loading="lazy" style={{width:'100%',height:120,objectFit:'cover',borderRadius:6}}/></a>:<a href={x.viewUrl} target="_blank" rel="noreferrer">باز کردن فایل</a>}
       <figcaption><small>{x.categoryLabel} · نسخه {x.version}<br/>{x.status}{x.scan==='INFECTED'?' · ⚠ آلوده':''}</small></figcaption></figure>)}</div>
      {d.documents.length===0&&<p>مدرکی بارگذاری نشده است.</p>}
     </section>
     <section><h4>خط زمانی</h4><ol>{d.events.map((e:any,i:number)=><li key={i}><small>{dt(e.createdAt)} · {e.status} · {e.message}</small></li>)}</ol></section>
    </>}
   </div></div>}
 </>;
}
