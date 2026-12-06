'use client';import {useEffect,useState} from 'react';import Link from 'next/link';import {parseFields,cleanData,faDigits,type Field} from '@/lib/forms';import {groupOf,MY_GROUP_FA} from '@/lib/portal-core';import {CheckCircle2,Plane} from 'lucide-react';import {useI18n} from '@/components/i18n/I18nProvider';import LangSwitcher from '@/components/i18n/LangSwitcher';import OwnDocumentsPanel from '@/components/OwnDocumentsPanel';import {getIdempotencyKey,clearIdempotencyKey} from '@/lib/idempotency-key';
/** Visa Portal: فقط اتباع غیرافغان. نمایش فقط راحتی است؛ قانون تابعیت در /api/requests و guardهای سرور اعمال می‌شود. */
export default function VisaPortal(){const {t,num}=useI18n();
 const [svc,setSvc]=useState<any>(null);const [me,setMe]=useState<any>(null);const [fd,setFd]=useState<Record<string,string>>({});const [fe,setFe]=useState<Record<string,string>>({});const [notes,setNotes]=useState('');const [error,setError]=useState('');const [done,setDone]=useState<any>(null);const [loading,setLoading]=useState(true);
 async function load(){const [s,a]=await Promise.all([fetch('/api/services'),fetch('/api/account')]);if(s.ok){const l=await s.json();setSvc(l.find((x:any)=>x.code==='VISA')||null)}if(a.ok)setMe(await a.json());setLoading(false)}
 useEffect(()=>{load()},[]);
 async function submit(e:React.FormEvent){e.preventDefault();setError('');setFe({});
  const chk=cleanData(parseFields(svc?.formSchema),fd);if(!chk.ok){setFe(Object.fromEntries(Object.entries(chk.errors).map(([k,m])=>[k,t(String(m))])));setError(t(chk.error));return}
  const storageKey='acms.request.visa';const r=await fetch('/api/requests',{method:'POST',headers:{'content-type':'application/json','Idempotency-Key':getIdempotencyKey(storageKey)},body:JSON.stringify({serviceId:svc.id,notes,formData:fd})});const d=await r.json();
  if(!r.ok){setError(t(d.error));if(d.errors)setFe(Object.fromEntries(Object.entries(d.errors).map(([k,m])=>[k,t(String(m))])))}else{clearIdempotencyKey(storageKey);setDone(d);setFd({});setNotes('');load()}}
 const visaRequests=(me?.requests||[]).filter((r:any)=>r.service?.code==='VISA');
 const today=new Date().toISOString().slice(0,10);
 return <main className="formPage"><div className="formTop"><Link href="/">{t('بازگشت به صفحه اصلی')}</Link><LangSwitcher/><b>ACMS <small>{t('پورتال ویزا')}</small></b></div>
  <div className="formShell"><div className="formIntro"><span className="eyebrow"><Plane size={14}/> {t('پورتال ویزا')}</span><h1>{t('درخواست آنلاین ویزا')}</h1><p>{t('این پورتال ویژهٔ اتباع غیرافغانستان است. درخواست، پرداخت و پیگیری به‌صورت آنلاین انجام می‌شود.')}</p></div>
  <section style={{marginBottom:18}}><h2>{t('مدارک هویتی من')}</h2><OwnDocumentsPanel/></section>
   {loading?<p>{t('در حال بارگذاری…')}</p>:!svc?<div className="errorBox">{t('خدمت ویزا در حال حاضر فعال نیست.')}</div>:
  <>{done&&<div className="successPanel"><CheckCircle2 size={40}/><h2>{t('درخواست شما ثبت شد')}</h2><p>{t('کد رهگیری را برای پیگیری پرونده نگهداری کنید.')}</p><strong>{done.trackingCode}</strong></div>}
  <form className="requestForm" onSubmit={submit}><div className="full"><small>{t('مدارک مورد نیاز')}: {svc.requirements?t(svc.requirements):'—'} · {t('هزینه')}: {svc.priceAvailable===false?'—':num(svc.fee)+' '+t('تومان')}</small></div>
   {parseFields(svc.formSchema).map((f:Field)=>{const val=fd[f.key]||'';const on=(v:string)=>{setFd({...fd,[f.key]:v});setFe(x=>({...x,[f.key]:''}))};const ltr=['phone','passport','number','year','date'].includes(f.type);
    return <label key={f.key} className={f.type==='textarea'?'full':undefined}>{t(f.label)}{f.required&&<b style={{color:'#b3261e'}}> *</b>}
     {f.type==='textarea'?<textarea rows={3} required={!!f.required} maxLength={1000} value={val} onChange={e=>on(e.target.value)}/>
     :f.type==='select'?<select required={!!f.required} value={val} onChange={e=>on(e.target.value)}><option value="">{t('انتخاب')}</option>{f.options?.map(o=><option key={o} value={o}>{t(o)}</option>)}</select>
     :<input required={!!f.required} dir={ltr?'ltr':undefined} type={f.type==='date'?'date':'text'} min={f.type==='date'&&f.when==='future'?today:undefined} maxLength={f.type==='date'?10:100} value={val} onChange={e=>on(['number','year'].includes(f.type)?faDigits(e.target.value):f.type==='passport'?faDigits(e.target.value).toUpperCase():e.target.value)}/>}
     {fe[f.key]&&<span className="fieldErr">{fe[f.key]}</span>}</label>})}
   <label className="full">{t('توضیحات تکمیلی')}<textarea rows={3} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
   {error&&<div className="errorBox full">{error}</div>}<button className="btn primary full">{t('ثبت درخواست ویزا')}</button></form>
  {visaRequests.length>0&&<section><h2>{t('درخواست‌های ویزای من')}</h2><ul>{visaRequests.map((r:any)=><li key={r.id}><b dir="ltr">{r.trackingCode}</b> — {t(MY_GROUP_FA[groupOf(r.status)])}</li>)}</ul></section>}</>}</div></main>}
