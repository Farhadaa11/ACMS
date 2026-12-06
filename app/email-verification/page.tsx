'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {useI18n} from '@/components/i18n/I18nProvider';

export default function EmailVerification(){
 const {t}=useI18n();const router=useRouter();
 const [email,setEmail]=useState('');const [challengeId,setChallengeId]=useState('');
 const [code,setCode]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 async function resend(){
  setBusy(true);setError('');
  try{
   const r=await fetch('/api/auth/email/resend',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email})});
   const d=await r.json().catch(()=>({}));
   if(d.challengeId)setChallengeId(d.challengeId);
   if(r.status===429)setError(t('تعداد درخواست‌ها زیاد است. چند دقیقه دیگر دوباره تلاش کنید.'));
  }catch{setError(t('اتصال به سرور برقرار نشد.'))}
  finally{setBusy(false)}
 }
 async function verify(){
  setBusy(true);setError('');
  try{
   const r=await fetch('/api/auth/email/verify',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,challengeId,code})});
   const d=await r.json().catch(()=>({}));
   if(!r.ok){setError(t(d.error||'کد نادرست یا منقضی شده است.'));return}
   router.push('/account');
  }catch{setError(t('اتصال به سرور برقرار نشد.'))}
  finally{setBusy(false)}
 }
 return <main className="loginPage"><section className="loginCard" aria-labelledby="email-verification-title">
  <h1 id="email-verification-title">{t('تأیید ایمیل')}</h1>
  <label>{t('ایمیل')}<input type="email" dir="ltr" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} /></label>
  <label>{t('کد ۶ رقمی')}<input inputMode="numeric" dir="ltr" autoComplete="one-time-code" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))}/></label>
  {error&&<div className="errorBox" role="alert">{error}</div>}
  <button type="button" className="btn" disabled={busy||!email} onClick={resend}>{t('ارسال دوباره کد')}</button>
  <button type="button" className="btn primary" disabled={busy||!challengeId||code.length!==6} onClick={verify}>{t('تأیید کد')}</button>
 </section></main>
}
