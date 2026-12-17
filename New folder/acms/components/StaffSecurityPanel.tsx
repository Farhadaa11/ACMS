'use client';
import {useEffect,useState} from 'react';
// وضعیت احراز هویت، تاریخچهٔ ورود و رویدادهای امنیتی یک کارمند (فقط ابرداده؛ بدون رمز/عکس/الگوی چهره).
const dt=(v:any)=>v?new Date(v).toLocaleString('fa-IR'):'—';
const ACT:Record<string,string>={LOGIN:'ورود موفق',PASSWORD_CHANGED:'تغییر رمز',PASSWORD_RESET:'بازنشانی رمز',USER_UNLOCKED:'رفع قفل حساب',FACE_ENROLLED:'ثبت/تعویض عکس بیومتریک',BIOMETRIC_PHOTO_VIEWED:'مشاهدهٔ عکس بیومتریک',BIOMETRIC_PHOTO_DENIED:'تلاش ردشده برای دیدن عکس بیومتریک'};
export default function StaffSecurityPanel({userId,onClose}:{userId:string;onClose:()=>void}){
 const [d,setD]=useState<any>(null);const [err,setErr]=useState('');
 useEffect(()=>{let live=true;(async()=>{try{const r=await fetch('/api/admin/staff-activity?userId='+encodeURIComponent(userId),{cache:'no-store'});const j=await r.json();if(!live)return;if(!r.ok)throw new Error(j.error||'دریافت نشد.');setD(j)}catch(e:any){if(live)setErr(e.message||'خطا')}})();return()=>{live=false}},[userId]);
 return <div className="adminPanel" style={{border:'2px solid #0d5dbb',marginBottom:12}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:8}}><h4>وضعیت احراز هویت و تاریخچهٔ امنیتی{d?`: ${d.user.fullName}`:''}</h4><button onClick={onClose}>بستن</button></div>
  {err&&<p role="alert" style={{color:'#a34b24'}}>{err}</p>}{!d&&!err&&<p>در حال بارگذاری…</p>}
  {d&&<>
   <ul style={{lineHeight:1.9,fontSize:13}}>
    <li>حساب: {d.user.active?'فعال':'غیرفعال'}{d.user.lockedUntil&&new Date(d.user.lockedUntil)>new Date()?` · قفل تا ${dt(d.user.lockedUntil)}`:''} · تلاش ناموفق پیاپی: {d.user.failedLogins}</li>
    <li>آخرین ورود: {dt(d.user.lastLoginAt)}</li>
    <li>رمز عبور: {d.user.mustChangePassword?`موقت — باید در اولین ورود تغییر کند (انقضا ${dt(d.user.tempPasswordExpiresAt)})`:'عادی'}</li>
    <li>بیومتریک: {d.biometric.enrolled?`عکس مرجع ثبت‌شده · رضایت ${dt(d.biometric.consentAt)}`:'ثبت نشده'} <small>(عکس و الگوی چهره برای مدیر شعبه قابل مشاهده نیست)</small></li></ul>
   <b>تاریخچهٔ ورود و تغییرات حساب</b>
   <div className="tableWrap"><table><thead><tr><th>رویداد</th><th>زمان</th><th>IP</th></tr></thead><tbody>{d.logins.length?d.logins.map((l:any,i:number)=><tr key={i}><td>{ACT[l.action]||l.action}</td><td>{dt(l.createdAt)}</td><td dir="ltr">{l.ipAddress||'—'}</td></tr>):<tr><td colSpan={3}>رویدادی ثبت نشده است.</td></tr>}</tbody></table></div>
   <b>رویدادهای امنیتی</b>
   <div className="tableWrap"><table><thead><tr><th>نوع</th><th>شدت</th><th>مسیر</th><th>زمان</th></tr></thead><tbody>{d.securityEvents.length?d.securityEvents.map((e:any,i:number)=><tr key={i}><td>{e.type}</td><td>{e.severity}</td><td dir="ltr">{e.path||'—'}</td><td>{dt(e.createdAt)}</td></tr>):<tr><td colSpan={4}>رویداد امنیتی ثبت نشده است.</td></tr>}</tbody></table></div></>}
 </div>}
