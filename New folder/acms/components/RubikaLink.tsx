'use client';import {useEffect,useState} from 'react';
// اتصال حساب روبیکا به حساب فعلی. کد فقط یک بار نمایش داده می‌شود و ۱۰ دقیقه اعتبار دارد.
const j=async(m:string)=>{const r=await fetch('/api/messenger/link',{method:m});return{ok:r.ok,status:r.status,d:await r.json().catch(()=>null)}};
export default function RubikaLink(){const [s,setS]=useState<any>(null);const [code,setCode]=useState<any>(null);const [m,setM]=useState('');
 async function load(){const r=await j('GET');if(r.ok)setS(r.d);else setM(r.d?.error||'خطا')}
 useEffect(()=>{load();const t=setInterval(load,5000);return()=>clearInterval(t)},[]);// پس از ارسال کد به ربات، وضعیت خودکار به‌روز می‌شود
 if(!s)return <p>{m||'در حال بارگذاری…'}</p>;
 async function gen(){setM('');const r=await j('POST');if(r.ok)setCode(r.d);else setM(r.d?.error||'خطا')}
 async function off(){if(!confirm('اتصال روبیکا قطع شود؟ اعلان‌ها و کد ورود دیگر ارسال نخواهد شد.'))return;await j('DELETE');setCode(null);load()}
 return <div className="requestForm">
  {m&&<p className="errorBox">{m}</p>}
  {!s.enabled&&<p className="errorBox full">اتصال روبیکا هنوز توسط مدیر سامانه فعال نشده است.</p>}
  {s.linked?<><p className="successMsg full">حساب روبیکای شما متصل است{s.linkedAt?' (از '+new Date(s.linkedAt).toLocaleDateString('fa-IR')+')':''}.</p><button className="btn full" onClick={off}>قطع اتصال</button></>
  :<>
   <ol className="full" style={{lineHeight:2}}><li>در روبیکا ربات سامانه{s.botUsername?' (@'+s.botUsername+')':''} را باز کنید و «Start» را بزنید.</li><li>دکمهٔ «دریافت کد اتصال» را بزنید.</li><li>کد را دقیقاً همان‌طور که نمایش داده می‌شود برای ربات بفرستید.</li></ol>
   <button className="btn primary full" disabled={!s.enabled} onClick={gen}>دریافت کد اتصال</button>
   {code&&<div className="card full" style={{padding:16,background:'#f4f7fb',borderRadius:12,textAlign:'center'}}><b dir="ltr" style={{fontSize:26,letterSpacing:2}}>{code.code}</b><br/><small>اعتبار {code.ttlMinutes} دقیقه · پس از ارسال، این صفحه خودکار «متصل» می‌شود.</small></div>}
  </>}
 </div>}
