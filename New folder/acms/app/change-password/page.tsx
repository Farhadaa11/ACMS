'use client';
import {useState} from 'react';
// صفحهٔ اجباری تغییر رمز موقت. عمداً بیرون از layoutهایی است که actor() را می‌خوانند، چون تا تغییر رمز آن‌ها fail-closed هستند.
export default function ChangePassword(){
 const [cur,setCur]=useState('');const [next,setNext]=useState('');const [again,setAgain]=useState('');const [msg,setMsg]=useState('');const [busy,setBusy]=useState(false);
 async function submit(){
  setMsg('');
  if(next!==again){setMsg('تکرار رمز جدید با رمز جدید یکسان نیست.');return}
  if(next.length<10||!/[A-Za-z]/.test(next)||!/[0-9]/.test(next)){setMsg('رمز جدید باید حداقل ۱۰ نویسه و شامل حرف و عدد باشد.');return}
  setBusy(true);
  try{const r=await fetch('/api/account/password',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({current:cur,next})});const j=await r.json().catch(()=>({}));
   if(r.status===401){window.location.href='/login';return}
   if(!r.ok)throw new Error(j.error||'تغییر رمز انجام نشد.');
   window.location.href=j.redirect||'/login'}
  catch(e:any){setMsg(e.message||'خطا')}finally{setBusy(false)}}
 return <main style={{maxWidth:420,margin:'40px auto',padding:16}}>
  <h1 style={{fontSize:20}}>تغییر رمز عبور موقت</h1>
  <p style={{fontSize:13,color:'#68758a'}}>رمز فعلی شما موقت است. برای ادامه، رمز جدید و محرمانهٔ خودتان را تعیین کنید؛ این رمز را هیچ‌کس، از جمله مدیران، نخواهد دید.</p>
  <div className="requestForm" style={{display:'grid',gap:10}}>
   <label>رمز موقت فعلی<input type="password" dir="ltr" autoComplete="current-password" value={cur} onChange={e=>setCur(e.target.value)}/></label>
   <label>رمز جدید<input type="password" dir="ltr" autoComplete="new-password" value={next} onChange={e=>setNext(e.target.value)}/></label>
   <label>تکرار رمز جدید<input type="password" dir="ltr" autoComplete="new-password" value={again} onChange={e=>setAgain(e.target.value)}/></label>
   <button className="btn primary" disabled={busy||!cur||!next||!again} onClick={submit}>ثبت رمز جدید</button>
   {msg&&<p role="alert" style={{color:'#a34b24',fontSize:13}}>{msg}</p>}
  </div></main>}
