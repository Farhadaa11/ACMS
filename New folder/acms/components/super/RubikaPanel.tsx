'use client';import {useEffect,useState} from 'react';import {api,dt,fa,useMsg,Loading,Empty,Table} from './ui';
const SL:any={QUEUED:'در صف',SENDING:'در حال ارسال',SENT:'ارسال‌شده',RETRY:'تلاش مجدد',FAILED:'ناموفق'};
const EL:any={OTP:'کد ورود',LINK_OK:'تأیید اتصال'};
const ERR:any={RUBIKA_NOT_CONFIGURED:'توکن تنظیم نشده',RUBIKA_DISABLED:'ربات غیرفعال',NO_ACTIVE_LINK:'حساب متصل نیست',RUBIKA_TIMEOUT:'مهلت پاسخ تمام شد',RUBIKA_NETWORK:'خطای شبکه',RUBIKA_REJECTED:'رد شده توسط روبیکا',RUBIKA_BAD_RESPONSE:'پاسخ نامعتبر'};
const errTxt=(c:string|null)=>c?(ERR[c]||(c.startsWith('RUBIKA_HTTP_')?'خطای HTTP '+c.slice(12):c)):'';
export default function RubikaPanel(){const [d,setD]=useState<any>(null);const [f,setF]=useState('');const [t,setT]=useState<any>({});const {node,ok,err}=useMsg();
 async function load(q=f){const r=await api('/api/admin/rubika'+(q?'?status='+q:''));if(r.ok){setD(r.d);setT(Object.fromEntries(r.d.events.map((e:any)=>[e.key,e.custom||''])))}else err(r.d?.error||'خطا')}
 useEffect(()=>{load()},[]);if(!d)return <>{node}<Loading/></>;
 const act=async(body:any,msg:string)=>{const r=await api('/api/admin/rubika','POST',body);r.ok&&r.d?.ok!==false?ok(msg):err(r.d?.error||errTxt(r.d?.errorCode)||'ناموفق');load()};
 return <div className="spStack">{node}
  <div className="adminPanel"><div className="panelHead"><h3>وضعیت ربات روبیکا</h3></div>
   <p>پیکربندی توکن: <b>{d.configured?'انجام شده':'نیازمند پیکربندی (RUBIKA_BOT_TOKEN در سرور)'}</b> · وضعیت: <b>{d.enabled?'فعال':'غیرفعال'}</b> · حالت ورود با کد: <b dir="ltr">{d.otpMode}</b></p>
   <p>آخرین دریافت پیام: {d.lastPollAt?dt(d.lastPollAt):'—'} {d.lastPollOk===false&&<span className="errTxt">(ناموفق: {errTxt(d.lastError)})</span>}</p>
   <p>صف: {Object.keys(SL).map(k=>SL[k]+' '+fa(d.counts[k]||0)).join(' · ')}</p>
   <div className="spRow"><button className="btn primary" onClick={async()=>{const r=await api('/api/admin/rubika','PATCH',{enabled:!d.enabled});r.ok?ok(d.enabled?'غیرفعال شد.':'فعال شد.'):err(r.d?.error||'خطا');load()}}>{d.enabled?'غیرفعال‌کردن ربات':'فعال‌کردن ربات'}</button>
   <button className="btn" onClick={()=>act({action:'test'},'اتصال به روبیکا برقرار است.')}>آزمون اتصال (getMe)</button>
   <button className="btn" onClick={()=>act({action:'flush'},'صف پردازش شد.')}>پردازش فوری صف</button></div></div>
  <div className="adminPanel"><div className="panelHead"><h3>متن پیام‌ها</h3></div><p className="spHint">جای‌نگهدارها: {'{tracking}'} کد رهگیری، {'{service}'} نام خدمت، {'{status}'} وضعیت. خالی = متن پیش‌فرض. اطلاعات هویتی در پیام‌ها قرار نمی‌گیرد.</p>
   {d.events.map((e:any)=><label key={e.key} style={{display:'block',margin:'10px 0'}}>{e.label}<textarea rows={2} placeholder={e.default} value={t[e.key]||''} onChange={x=>setT({...t,[e.key]:x.target.value})} style={{width:'100%'}}/></label>)}
   <button className="btn primary" onClick={async()=>{const r=await api('/api/admin/rubika','PATCH',{templates:t});r.ok?ok('ذخیره شد.'):err(r.d?.error||'ذخیره نشد');load()}}>ذخیرهٔ متن‌ها</button></div>
  <div className="adminPanel"><div className="panelHead"><h3>تاریخچهٔ پیام‌ها</h3><select value={f} onChange={e=>{setF(e.target.value);load(e.target.value)}}><option value="">همه</option>{Object.keys(SL).map(k=><option key={k} value={k}>{SL[k]}</option>)}</select></div>
   {d.messages.length===0?<Empty/>:<Table><thead><tr><th>زمان</th><th>رویداد</th><th>کد رهگیری</th><th>گیرنده</th><th>وضعیت</th><th>تلاش</th><th>خطا</th><th></th></tr></thead><tbody>{d.messages.map((m:any)=><tr key={m.id}><td>{dt(m.createdAt)}</td><td>{d.events.find((e:any)=>e.key===m.event)?.label||EL[m.event]||m.event}</td><td dir="ltr">{m.tracking||'—'}</td><td dir="ltr">{m.user||'—'}</td><td>{SL[m.status]||m.status}</td><td>{fa(m.attempts)}</td><td>{errTxt(m.errorCode)}</td><td>{m.status==='FAILED'&&['OTP','LINK_OK'].indexOf(m.event)<0&&<button onClick={()=>act({action:'retry',id:m.id},'برای ارسال مجدد در صف قرار گرفت.')}>ارسال مجدد</button>}</td></tr>)}</tbody></Table>}</div>
  <div className="adminPanel"><div className="panelHead"><h3>حساب‌های متصل</h3></div>
   {d.links.length===0?<Empty/>:<Table><thead><tr><th>کاربر</th><th>نقش</th><th>وضعیت</th><th>تاریخ اتصال</th><th></th></tr></thead><tbody>{d.links.map((l:any)=><tr key={l.id}><td>{l.user?.fullName} <small dir="ltr">({l.user?.username})</small></td><td>{l.user?.role}</td><td>{l.active?'متصل':'قطع‌شده'}</td><td>{dt(l.linkedAt)}</td><td>{l.active&&<button onClick={()=>confirm('اتصال این کاربر قطع شود؟')&&act({action:'revoke',userId:l.user.id},'اتصال قطع شد.')}>قطع اتصال</button>}</td></tr>)}</tbody></Table>}</div></div>}
