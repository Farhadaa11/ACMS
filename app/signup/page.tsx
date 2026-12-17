'use client';
import {useState} from 'react';import Link from 'next/link';import {useRouter} from 'next/navigation';import Image from 'next/image';
import {validateSignup,LABELS} from '@/lib/validation/profile';
import {requirementsFor} from '@/lib/required-docs-core';
import type {SignupTrack} from '@/lib/portal-core';
import PhotoField,{type PhotoValue} from '@/components/face/PhotoField';
import FaceCapture,{type FaceResult,type FaceSession} from '@/components/face/FaceCapture';
import DocumentScan,{type ScanValue} from '@/components/face/DocumentScan';
import {stepsFor,docFaceDecision,type FlowStep} from '@/lib/identity/flow-core';
import {useI18n} from '@/components/i18n/I18nProvider';import LangSwitcher from '@/components/i18n/LangSwitcher';

const EMPTY:any={fullName:'',fatherName:'',grandfatherName:'',placeOfBirth:'',dateOfBirth:'',gender:'',residenceCountry:'',residenceCity:'',address:'',addressProvince:'',addressDistrict:'',addressNeighborhood:'',addressStreet:'',addressAlley:'',addressHouseNumber:'',deliveryInstructions:'',deliveryAddress:'',deliveryRecipientName:'',deliveryRecipientPhone:'',postalCode:'',phone:'',secondaryPhone:'',identityDocumentType:'',identityDocumentNumber:'',username:'',password:'',confirmPassword:'',email:'',consent:false};
const RED={color:'#b3261e'} as const;

/**
 * ثبت‌نام شهروند با دو مسیر جدا (دکمه‌های بالای صفحه): «تبعهٔ افغانستان» و «غیر افغان».
 * - افغان: تابعیت ثابت افغانستان؛ مدرک اصلی یکی از تذکره/پاسپورت/کارت آمایش؛ پورتال خدمات کنسولی (بدون ویزا).
 * - غیرافغان: ایران یا سایر کشورها؛ مدرک اصلی پاسپورت (ایرانی: پاسپورت و کارت ملی هر دو، اسکن‌ها پس از ثبت‌نام)؛ فقط پورتال ویزا.
 * در هر دو مسیر: عکس ۳×۴ + تأیید زندهٔ چهره + رضایت‌نامهٔ بیومتریک الزامی است. این صفحه فقط راحتی کاربر است؛ سرور انتخاب را با تابعیت می‌سنجد (validateSignup با requireTrack).
 */
export default function Signup(){
 const {t}=useI18n();const r=useRouter();
 const [track,setTrack]=useState<SignupTrack|null>(null);const [nat,setNat]=useState<''|'IR'|'OTHER'>('');
 const [f,setF]=useState<any>(EMPTY);const [fe,setFe]=useState<Record<string,string>>({});const [e,setE]=useState('');const [busy,setBusy]=useState(false);
 const [photo,setPhoto]=useState<PhotoValue|null>(null);const [live,setLive]=useState<FaceResult|null>(null);const [ch,setCh]=useState<FaceSession|null>(null);
 const [step,setStep]=useState<'INFO'|FlowStep>('INFO');const [scan,setScan]=useState<ScanValue|null>(null);const [consent,setConsent]=useState(false);const [photoFeeConsent,setPhotoFeeConsent]=useState(false);
 const set=(k:string,v:any)=>{setF((x:any)=>({...x,[k]:v}));setFe(x=>({...x,[k]:''}))};
 const pick=(tr:SignupTrack)=>{if(tr===track)return;setTrack(tr);setStep('INFO');setPhoto(null);setScan(null);setLive(null);setConsent(false);setPhotoFeeConsent(false);setNat('');setE('');setFe({});setF((x:any)=>({...x,identityDocumentType:tr==='NON_AFGHAN'?'PASSPORT':''}))};
 const nationality=track==='AFGHAN'?'AF':track==='NON_AFGHAN'?nat:'';
 const needs=nationality?requirementsFor(nationality):[];
 const mark=<b style={RED}>*</b>;
 // نام پارامتر عمداً «type» است (نه «t») تا تابع ترجمهٔ t سایه نیفتد.
  const inp=(k:string,type='text',dir:'rtl'|'ltr'='rtl')=><label>{t(LABELS[k])} {mark}<input required type={type} dir={dir} value={f[k]} onChange={ev=>set(k,ev.target.value)} aria-invalid={!!fe[k]}/>{fe[k]&&<span className="fieldErr">{fe[k]}</span>}</label>;
  const optInp=(k:string,type='text',dir:'rtl'|'ltr'='rtl')=><label>{t(LABELS[k])}<input type={type} dir={dir} value={f[k]||''} onChange={ev=>set(k,ev.target.value)} aria-invalid={!!fe[k]}/>{fe[k]&&<span className="fieldErr">{fe[k]}</span>}</label>;
 const body=()=>({...f,track,nationality,identityDocumentType:track==='NON_AFGHAN'?'PASSPORT':f.identityDocumentType});

 const flow=stepsFor(track);const STEP_FA:Record<string,string>={INFO:'اطلاعات',PHOTO:'عکس ۳×۴',DOCUMENT:track==='NON_AFGHAN'?'پاسپورت':'مدرک هویتی',FACE:'تأیید چهره'};
 // غیرافغان: مرجع چهره = چهرهٔ برش‌خوردهٔ پاسپورت؛ افغان: عکس ۳×۴ جداگانه
 const ref:PhotoValue|null=track==='NON_AFGHAN'?(scan?.reference??null):photo;
 const docMatch=track==='AFGHAN'&&photo&&scan?docFaceDecision(photo.descriptor,scan.descriptor):null;
 const goNext=()=>{const order:('INFO'|FlowStep)[]=['INFO',...flow];const i=order.indexOf(step);setE('');if(i>=0&&i<order.length-1)setStep(order[i+1])};
 const goBack=()=>{const order:('INFO'|FlowStep)[]=['INFO',...flow];const i=order.indexOf(step);setE('');if(i>0){setLive(null);setStep(order[i-1])}};
 function infoNext(ev:React.FormEvent){ev.preventDefault();setE('');
  const v=validateSignup({...body(),consent:true},new Date(),{requireTrack:true});
  const errs:Record<string,string>=v.ok?{}:Object.fromEntries(Object.entries(v.errors).filter(([k])=>k!=='consent').map(([k,m])=>[k,t(m as string)]));
  if(track==='NON_AFGHAN'&&!nat)errs.nationality=t('تابعیت را انتخاب کنید');
  setFe(errs);if(Object.keys(errs).length){setE(Object.values(errs)[0]);return}goNext()}

 async function startLive(){setE('');if(!ref){setFe(x=>({...x,live:t('ابتدا مراحل پیشین را کامل کنید.')}));return}
  const x=await fetch('/api/auth/face/challenge',{method:'POST'});const d=await x.json();if(!x.ok){setE(t(d.error));return}
  setCh({challengeId:d.challengeId,steps:d.steps,voiceCode:d.voiceCode,expiresAt:d.expiresAt})}
 function liveDone(res:FaceResult){setLive(res);setCh(null)}

 async function go(){setE('');
  const errs:Record<string,string>={};
  if(!ref)errs.photo=track==='NON_AFGHAN'?t('اسکن پاسپورت الزامی است.'):t('عکس ۳×۴ الزامی است.');
  if(!scan)errs.doc=t('اسکن مدرک الزامی است.');
  if(docMatch?.decision==='MISMATCH'||docMatch?.decision==='INVALID')errs.doc=t('چهرهٔ مدرک با عکس ۳×۴ یکسان نیست.');
  if(!live)errs.live=t('تأیید زندهٔ چهره الزامی است.');if(!consent)errs.consent=t('رضایت‌نامه الزامی است.');
  setFe(errs);if(Object.keys(errs).length){setE(Object.values(errs)[0]);return}
  setBusy(true);
  const x=await fetch('/api/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...body(),consent:true,photoFeeConsent:true,photo:ref!.dataUrl,photoDescriptor:ref!.descriptor,docDescriptor:scan!.descriptor,challengeId:live!.challengeId})});
  const d=await x.json().catch(()=>({error:t('خطای شبکه.')}));
  if(x.ok){
   // حساب ساخته شد (نشست برقرار است)؛ اسکن مدرک همین‌جا با رمزنگاری ذخیره و برای بررسی کارمند ارسال می‌شود.
   // اگر ارسال نشد، کاربر در پورتال از «مدارک هویتی من» دوباره بارگذاری می‌کند.
   try{const fd=new FormData();fd.set('file',scan!.file);fd.set('documentType',body().identityDocumentType);fd.set('side','FRONT');await fetch('/api/account/identity-docs',{method:'POST',body:fd})}catch{}
   setBusy(false);r.push(d.redirect||'/email-verification');return}
  setBusy(false);setE(t(d.error));if(d.fields)setFe(Object.fromEntries(Object.entries(d.fields).map(([k,m])=>[k,t(String(m))])));
  if(d.fields?.doc){setScan(null);setStep('DOCUMENT')}
  else if(d.fields?.live||/زنده/.test(d.error||'')||x.status===400&&!d.fields)setLive(null)}

 return <main className="loginPage"><section className="loginCard" style={{maxWidth:640}}>
  <div className="loginLogo"><Image src="/images/emblem.png" width={80} height={80} alt={t('نشان')}/><span>ACMS</span></div>
  <div className="langFloat"><LangSwitcher className="onDark"/></div>
  <h1>{t('ثبت‌نام شهروند')}</h1>

  {/* دو دکمهٔ مسیر ثبت‌نام */}
  <div className="trackSwitch" role="radiogroup" aria-label={t('نوع ثبت‌نام را انتخاب کنید')}>
   <button type="button" role="radio" aria-checked={track==='AFGHAN'} className={'trackBtn'+(track==='AFGHAN'?' on':'')} onClick={()=>pick('AFGHAN')} disabled={!!ch}>
    <strong>{t('تبعهٔ افغانستان')}</strong><small>{t('خدمات کنسولی ویژهٔ اتباع افغانستان؛ بدون خدمت ویزا')}</small></button>
   <button type="button" role="radio" aria-checked={track==='NON_AFGHAN'} className={'trackBtn'+(track==='NON_AFGHAN'?' on':'')} onClick={()=>pick('NON_AFGHAN')} disabled={!!ch}>
    <strong>{t('غیر افغان')}</strong><small>{t('فقط پورتال ویزا (درخواست آنلاین ویزا)')}</small></button>
  </div>
  {fe.track&&<span className="fieldErr">{fe.track}</span>}

  {!track?<p>{t('نوع ثبت‌نام را انتخاب کنید')}</p>:<>
  <p>{t('همهٔ فیلدها')} ({mark}) {t('اجباری‌اند. هویت شما با عکس ۳×۴ و تأیید زندهٔ چهره ثبت می‌شود. در نسخهٔ نمایشی از اطلاعات ساختگی استفاده کنید.')}</p>
  {track==='AFGHAN'&&<p className="trackNote">{t('اتباع افغانستان برای ویزا به سفارت مراجعه نمی‌کنند؛ پورتال ویزا فقط برای غیرافغان‌هاست.')}</p>}
  {ch?<><h3>{t('تأیید زندهٔ چهره')}</h3><FaceCapture session={ch} stepUrl="/api/auth/face/step" onDone={liveDone} onCancel={()=>setCh(null)}/></>:<>

  <ol className="wizSteps" aria-label={t('مراحل')} style={{display:'flex',gap:6,listStyle:'none',padding:0,margin:'8px 0',flexWrap:'wrap',fontSize:13}}>
   {['INFO',...flow].map((k,i)=>{const order=['INFO',...flow];const cur=order.indexOf(step);return <li key={k} style={{padding:'4px 10px',borderRadius:14,background:i<cur?'#167447':i===cur?'#0b5cab':'#e6ebf2',color:i<=cur?'#fff':'#455',fontWeight:i===cur?700:400}}>{i<cur?'✓ ':''}{i+1}. {t(STEP_FA[k])}</li>})}
  </ol>
  {step==='INFO'&&(
  <form onSubmit={infoNext} noValidate>
   <div className="twoFields">{inp('fullName')}{inp('fatherName')}{inp('dateOfBirth','date','ltr')}
    <label>{t(LABELS.gender)} {mark}<select required value={f.gender} onChange={ev=>set('gender',ev.target.value)}><option value="">{t('انتخاب…')}</option><option value="MALE">{t('مرد')}</option><option value="FEMALE">{t('زن')}</option></select>{fe.gender&&<span className="fieldErr">{fe.gender}</span>}</label>
    {track==='AFGHAN'
     ?<label>{t('تابعیت')} {mark}<input value={t('افغانستان')} readOnly aria-readonly="true"/></label>
     :<label>{t('تابعیت')} {mark}<select required value={nat} onChange={ev=>{setNat(ev.target.value as any);setFe(x=>({...x,nationality:''}))}} aria-invalid={!!fe.nationality}><option value="">{t('تابعیت را انتخاب کنید')}</option><option value="IR">{t('ایران')}</option><option value="OTHER">{t('سایر کشورها')}</option></select>{fe.nationality&&<span className="fieldErr">{fe.nationality}</span>}</label>}
    {inp('residenceCountry')}{inp('residenceCity')}{inp('phone','tel','ltr')}</div>
   <label>{t(LABELS.address)} {mark}<textarea required rows={2} value={f.address} onChange={ev=>set('address',ev.target.value)} placeholder={t('لطفاً آدرس کامل محل سکونت را وارد کنید')}/>{fe.address&&<span className="fieldErr">{fe.address}</span>}</label>
   <label>{t(LABELS.postalCode)} {mark}<input required dir="ltr" inputMode="numeric" maxLength={12} value={f.postalCode} onChange={ev=>set('postalCode',ev.target.value.replace(/[^0-9۰-۹٠-٩]/g,''))} placeholder={t('کد پستی محل سکونت')}/>{fe.postalCode&&<span className="fieldErr">{fe.postalCode}</span>}</label>
   <p className="trackNote">{t('مشخصات تکمیلی پروفایل و نشانی تحویل (اختیاری)')}</p>
   <div className="twoFields">{optInp('grandfatherName')}{optInp('placeOfBirth')}{optInp('secondaryPhone','tel','ltr')}{optInp('addressProvince')}{optInp('addressDistrict')}{optInp('addressNeighborhood')}{optInp('addressStreet')}{optInp('addressAlley')}{optInp('addressHouseNumber')}{optInp('deliveryRecipientName')}{optInp('deliveryRecipientPhone','tel','ltr')}</div>
   <label>{t(LABELS.deliveryAddress)}<textarea rows={2} value={f.deliveryAddress||''} onChange={ev=>set('deliveryAddress',ev.target.value)} placeholder={t('فقط اگر نشانی تحویل با محل سکونت متفاوت است')}/>{fe.deliveryAddress&&<span className="fieldErr">{fe.deliveryAddress}</span>}</label>
   <label>{t(LABELS.deliveryInstructions)}<textarea rows={2} value={f.deliveryInstructions||''} onChange={ev=>set('deliveryInstructions',ev.target.value)}/>{fe.deliveryInstructions&&<span className="fieldErr">{fe.deliveryInstructions}</span>}</label>

   {needs.length>0&&<div className="docNeeds"><b>{t('مدارک لازم (اسکن آن‌ها پس از ثبت‌نام بارگذاری می‌شود)')}</b><ul>{needs.map(n=><li key={n.id}>{t(n.label)}</li>)}</ul>
    {track==='NON_AFGHAN'&&<small>{t('تا بارگذاری همهٔ مدارک لازم، ثبت درخواست ویزا باز نمی‌شود.')}</small>}</div>}

   <div className="twoFields">
    {track==='AFGHAN'
     ?<label>{t(LABELS.identityDocumentType)} {mark}<select required value={f.identityDocumentType} onChange={ev=>set('identityDocumentType',ev.target.value)}><option value="">{t('انتخاب…')}</option><option value="TAZKIRA">{t('تذکره')}</option><option value="PASSPORT">{t('پاسپورت')}</option><option value="AMAYESH">{t('کارت آمایش')}</option></select>{fe.identityDocumentType&&<span className="fieldErr">{fe.identityDocumentType}</span>}</label>
     :<label>{t(LABELS.identityDocumentType)} {mark}<input value={t('پاسپورت (مدرک اصلی غیرافغان)')} readOnly aria-readonly="true"/></label>}
    {inp('identityDocumentNumber','text','ltr')}{inp('username','text','ltr')}{inp('email','email','ltr')}
    {inp('password','password','ltr')}<label>{t('تکرار رمز عبور')} {mark}<input required type="password" dir="ltr" autoComplete="new-password" value={f.confirmPassword} onChange={ev=>set('confirmPassword',ev.target.value)} aria-invalid={!!fe.confirmPassword}/>{fe.confirmPassword&&<span className="fieldErr">{fe.confirmPassword}</span>}</label></div>

   {e&&<div className="errorBox" role="alert">{e}</div>}
   <button className="btn primary">{t('ادامه')}</button>
  </form>
  )}
  {step==='PHOTO'&&<section>
   <h3>{t('عکس ۳×۴')} {mark}</h3>
   <div className="formNotice">لطفاً عکس واضح ۳×۴ وارد کنید؛ این عکس در اسناد رسمی و مدارک کنسولی استفاده می‌شود. هزینهٔ استفاده از عکس برای هر عضو خانواده ۲۰۰٬۰۰۰ تومان و سهم سامانه برای هر عضو ۳۰٬۰۰۰ تومان است؛ هر دو مورد در فاکتور نهایی درج می‌شود.</div>
   <label style={{display:'flex',gap:8,alignItems:'flex-start',margin:'8px 0'}}><input type="checkbox" checked={photoFeeConsent} onChange={ev=>setPhotoFeeConsent(ev.target.checked)} style={{width:'auto',marginTop:4}}/><span>اطلاع از هزینهٔ استفاده از عکس و سهم سامانه را تأیید می‌کنم.</span></label>
   <PhotoField value={photo} onChange={v=>{setPhoto(v);setLive(null);setFe(x=>({...x,photo:''}))}} error={fe.photo}/>
   {e&&<div className="errorBox" role="alert">{e}</div>}
   <div style={{display:'flex',gap:8,marginTop:10}}><button type="button" className="btn" onClick={goBack}>{t('بازگشت')}</button><button type="button" className="btn primary" disabled={!photo||!photoFeeConsent} onClick={goNext}>{t('ادامه')}</button></div></section>}
  {step==='DOCUMENT'&&<section>
   <div className="formNotice">پس از ثبت‌نام، اطلاعات قابل استخراج از تصویر مدرک با نام، نام پدر، تاریخ تولد و شماره مدرک واردشده مقایسه می‌شود. نتیجهٔ نهایی هویت با بررسی کارمند مجاز تأیید خواهد شد.</div>
   <h3>{track==='NON_AFGHAN'?t('اسکن پاسپورت'):t('اسکن مدرک هویتی')} {mark}</h3>
   {track==='AFGHAN'&&<p className="trackNote">{t('مدرک انتخاب‌شده')}: {t(f.identityDocumentType==='TAZKIRA'?'تذکره':f.identityDocumentType==='AMAYESH'?'کارت آمایش':'پاسپورت')}</p>}
   <DocumentScan docType={body().identityDocumentType} reference={track==='NON_AFGHAN'} value={scan} onChange={v=>{setScan(v);setLive(null);setFe(x=>({...x,doc:''}))}} error={fe.doc}/>
   {docMatch?.decision==='MATCH'&&<p className="faceOk">✓ {t('چهرهٔ مدرک با عکس ۳×۴ یکسان است.')}</p>}
   {docMatch?.decision==='REVIEW'&&<p style={{color:'#a34b24'}}>⚠ {t('شباهت چهره متوسط است؛ ثبت‌نام ادامه می‌یابد و کارمند بررسی می‌کند.')}</p>}
    {docMatch?.decision==='MISMATCH'&&<div style={{color:'#a34b24'}} role="alert">⚠ {t('چهرهٔ روی مدرک با عکس ۳×۴ یکسان تشخیص داده نشد. اگر عکس‌ها درست‌اند، ادامه دهید؛ پرونده برای بررسی کارمند ارجاع می‌شود.')}</div>}
    {docMatch?.decision==='INVALID'&&<div style={{color:'#a34b24'}} role="alert">⚠ {t('چهره‌ای در تصویر مدرک یا عکس ۳×۴ پیدا نشد؛ ممکن است کیفیت تصویر پایین باشد. عکس واضح‌تر بگیرید، یا ادامه دهید تا کارمند بررسی کند.')}</div>}
   {track==='NON_AFGHAN'&&nat==='IR'&&<small>{t('کارت ملی ایران را پس از ثبت‌نام در پورتال بارگذاری می‌کنید.')}</small>}
   {e&&<div className="errorBox" role="alert">{e}</div>}
   <div style={{display:'flex',gap:8,marginTop:10}}><button type="button" className="btn" onClick={goBack}>{t('بازگشت')}</button><button type="button" className="btn primary" disabled={!scan||!ref} onClick={goNext}>{t('ادامه')}</button></div></section>}
  {step==='FACE'&&<section>
   <h3>{t('تأیید زنده')} {mark}</h3>
   {live?<p className="faceOk">✓ {t('تأیید زندهٔ چهره انجام شد')} <button type="button" className="btn" onClick={()=>{setLive(null);startLive()}}>{t('تکرار')}</button></p>
    :<><button type="button" className="btn" disabled={!ref} onClick={startLive}>{t('شروع تأیید زنده با دوربین')}</button>{fe.live&&<span className="fieldErr">{fe.live}</span>}</>}
   <label style={{display:'flex',gap:8,alignItems:'flex-start',marginTop:10}}><input type="checkbox" checked={consent} onChange={ev=>setConsent(ev.target.checked)} style={{width:'auto',marginTop:4}}/><span>{t('با ثبت و نگهداری رمزنگاری‌شدهٔ عکس ۳×۴ و الگوی چهرهٔ خود، فقط برای تأیید هویت در این سامانه، موافقم.')} {mark}{fe.consent&&<span className="fieldErr">{fe.consent}</span>}</span></label>
   {e&&<div className="errorBox" role="alert">{e}</div>}
   <div style={{display:'flex',gap:8,marginTop:10}}><button type="button" className="btn" onClick={goBack} disabled={busy}>{t('بازگشت')}</button><button type="button" className="btn primary" disabled={busy||!live||!consent} onClick={go}>{busy?t('در حال ثبت…'):t('ایجاد حساب')}</button></div></section>}
  
  </>}</>}
  <Link className="backLink" href="/login">{t('حساب دارید؟ ورود')}</Link></section></main>}
