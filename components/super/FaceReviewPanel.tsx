'use client';import {useCallback,useEffect,useState} from 'react';import {api,dt,Loading,Empty,Table,useMsg} from './ui';
const DECISIONS=[
 {id:'APPROVE',t:'تأیید هویت',needReason:false},
 {id:'REQUEST_RECAPTURE',t:'درخواست ثبت مجدد چهره',needReason:false},
 {id:'ESCALATE',t:'ارجاع به بررسی بالاتر',needReason:true},
 {id:'REJECT',t:'رد هویت',needReason:true},
] as const;
export default function FaceReviewPanel(){
 const [rows,setRows]=useState<any[]|null>(null);const [status,setStatus]=useState('PENDING');const [reason,setReason]=useState<Record<string,string>>({});const [busy,setBusy]=useState('');const msg=useMsg();
 const load=useCallback(()=>{setRows(null);api('/api/staff/review?status='+status+'&limit=100').then(r=>{if(r.ok)setRows(r.d.reviews||[]);else{msg.err(r.d?.error||'خطا در دریافت صف بررسی');setRows([])}})},[status]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{load()},[load]);
 async function decide(r:any,decision:string,needReason:boolean){
  const rs=(reason[r.userId]||'').trim();
  if(needReason&&!rs){msg.err('برای این تصمیم، دلیل الزامی است.');return}
  setBusy(r.userId+decision);
  const res=await api('/api/staff/review/decide','POST',{reviewId:r.reviewId,decision,reason:rs||undefined});
  setBusy('');
  if(res.ok){msg.ok('تصمیم ثبت شد.');load()}else msg.err(res.d?.error||'ثبت تصمیم ناموفق بود.');
 }
 if(!rows)return <Loading/>;
 return <div className="adminPanel">{msg.node}
  <div className="panelHead"><h3>بررسی انسانی هویت چهره</h3>
   <select aria-label="وضعیت" value={status} onChange={e=>setStatus(e.target.value)}><option value="PENDING">در انتظار بررسی</option><option value="APPROVED">تأییدشده</option><option value="REJECTED">ردشده</option></select></div>
  <p>شهروندانی که تأیید خودکار چهره‌شان قطعی نشده است اینجا دیده می‌شوند. رد یا ارجاع بدون دلیل ثبت نمی‌شود و برای هر مدرک فقط یک تصمیم نهایی معتبر است.</p>
  {rows.length===0?<Empty t="موردی در این وضعیت نیست."/>:<Table><thead><tr><th>شهروند</th><th>زمان ارجاع</th><th>دلیل ارجاع</th><th>امتیاز ریسک</th><th>شعبه</th><th>تصمیم</th></tr></thead>
   <tbody>{rows.map(r=><tr key={r.userId}>
    <td>{r.fullName}<br/><span dir="ltr">{r.username}</span></td>
    <td>{dt(r.faceReviewAt||r.createdAt)}</td><td dir="ltr">{r.faceReviewReason||'—'}</td><td>{r.riskScore??'—'}</td><td>{r.consulate?.name||'بدون شعبه'}</td>
    <td>{r.decidable&&r.reviewId&&status==='PENDING'?
      <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
       <input aria-label="دلیل تصمیم" placeholder="دلیل (برای رد/ارجاع الزامی)" value={reason[r.userId]||''} onChange={e=>setReason(s=>({...s,[r.userId]:e.target.value}))} style={{minWidth:180}}/>
       {DECISIONS.map(d=><button key={d.id} disabled={!!busy} onClick={()=>decide(r,d.id,d.needReason)}>{busy===r.userId+d.id?'…':d.t}</button>)}
      </div>
      :<span>{r.reviewId?'تصمیم‌گیری شده است':'شاهد قابل‌تصمیم یافت نشد'}</span>}</td>
   </tr>)}</tbody></Table>}
 </div>}
