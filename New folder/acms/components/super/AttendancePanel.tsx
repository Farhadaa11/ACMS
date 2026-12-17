'use client';import {useEffect,useState,useCallback} from 'react';import {api,dt,useMsg,Loading,Empty,Table} from './ui';
/** بخش «حضور من» برای همهٔ کارکنان؛ جدول همهٔ کارکنان فقط وقتی سرور اجازه دهد (attendance.view) پر می‌شود. */
export default function AttendancePanel({canViewAll=false}:{canViewAll?:boolean}){
 const [me,setMe]=useState<any>(null);const [all,setAll]=useState<any[]|null>(null);const [days,setDays]=useState(7);const [busy,setBusy]=useState(false);const m=useMsg();
 const load=useCallback(()=>{api('/api/attendance').then(r=>r.ok?setMe(r.d):m.err(r.d?.error||'خطا'));if(canViewAll)api('/api/admin/attendance?days='+days).then(r=>setAll(r.ok?r.d.rows:[]))},[canViewAll,days]);
 useEffect(()=>{load()},[load]);
 async function act(a:'in'|'out'){setBusy(true);m.clear();const r=await api('/api/attendance','POST',{action:a});setBusy(false);r.ok?m.ok(a==='in'?'ورود ثبت شد.':'خروج ثبت شد.'):m.err(r.d?.error||'ثبت نشد.');load()}
 if(!me)return <Loading/>;const open=!!me.open;
 return <div className="adminPanel">{m.node}
  <div className="panelHead"><h3>حضور من</h3></div>
  <p>وضعیت: <b>{open?'در محل کار (از '+dt(me.open.checkInAt)+')':'خارج از شیفت'}</b>{me.faceRequired&&<> · تأیید چهره برای ورود الزامی است</>}</p>
  <div style={{display:'flex',gap:8,marginBottom:12}}><button disabled={busy||open} onClick={()=>act('in')}>ثبت ورود</button><button disabled={busy||!open} onClick={()=>act('out')}>ثبت خروج</button></div>
  {me.rows.length===0?<Empty/>:<Table><thead><tr><th>ورود</th><th>خروج</th><th>چهره</th><th>وضعیت</th></tr></thead><tbody>{me.rows.map((r:any)=><tr key={r.id}><td>{dt(r.checkInAt)}</td><td>{dt(r.checkOutAt)}</td><td>{r.faceVerified?'تأییدشده':'—'}</td><td>{r.status==='FLAGGED'?'نیازمند بررسی':'عادی'}</td></tr>)}</tbody></Table>}
  {canViewAll&&<><div className="panelHead" style={{marginTop:24}}><h3>حضور کارکنان</h3><select value={days} onChange={e=>setDays(+e.target.value)} aria-label="بازه"><option value={1}>امروز</option><option value={7}>۷ روز</option><option value={30}>۳۰ روز</option></select></div>
   {!all?<Loading/>:all.length===0?<Empty/>:<Table><thead><tr><th>کارمند</th><th>نقش</th><th>مرکز</th><th>ورود</th><th>خروج</th><th>IP</th><th>چهره</th><th>وضعیت</th></tr></thead><tbody>{all.map(r=><tr key={r.id}><td>{r.fullName} <small dir="ltr">({r.username})</small></td><td dir="ltr">{r.role}</td><td>{r.center}</td><td>{dt(r.checkInAt)}</td><td>{dt(r.checkOutAt)}</td><td dir="ltr">{r.ip||'—'}</td><td>{r.faceVerified?'تأییدشده':'—'}</td><td>{r.status==='FLAGGED'?'نیازمند بررسی':'عادی'}</td></tr>)}</tbody></Table>}</>}
 </div>}
