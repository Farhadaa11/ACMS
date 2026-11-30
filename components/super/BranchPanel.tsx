'use client';import {useEffect,useState} from 'react';import {api,fa,useMsg,Loading,Empty,Table} from './ui';
const TL:any={EMBASSY:'سفارت',CONSULATE:'کنسولگری',REPRESENTATION:'نمایندگی'};
const SL:any={SUBMITTED:'ثبت‌شده',DOCUMENTS_RECEIVED:'دریافت مدارک',UNDER_REVIEW:'در بررسی',NEEDS_CORRECTION:'نیازمند اصلاح',EXPERT_APPROVED:'تأیید کارشناس',MANAGER_APPROVED:'تأیید مدیر',IN_PROGRESS:'در حال انجام',COMPLETED:'تکمیل‌شده',READY_FOR_PICKUP:'آماده تحویل'};
const EMPTY={name:'',city:'',code:'',type:'CONSULATE',namePs:'',nameEn:'',parentId:'',address:'',phone:'',email:'',timeZone:'Asia/Tehran'};
export default function BranchPanel(){const [rows,setRows]=useState<any[]|null>(null);const [me,setMe]=useState<any>(null);const [f,setF]=useState<any>(null);const {node,ok,err}=useMsg();
 async function load(){const r=await api('/api/admin/branches');r.ok?setRows(r.d):(err(r.d?.error||'خطا'),setRows([]))}
 useEffect(()=>{load();api('/api/admin/me').then(r=>r.ok&&setMe(r.d))},[]);
 if(!rows)return <Loading/>;const manage=!!me?.permissions?.includes('branch.manage');const embassies=rows.filter(x=>x.type==='EMBASSY');
 async function save(){const body:any={...f};for(const k of Object.keys(body))if(body[k]==='')body[k]=null;if(!body.timeZone)delete body.timeZone;
  const id=f.id;const r=id?await api('/api/admin/branches','PATCH',body):await api('/api/admin/branches','POST',body);
  if(r.ok){ok(id?'شعبه به‌روز شد.':'شعبه ایجاد شد.');setF(null);load()}else err(r.d?.error||'ذخیره نشد')}
 const inp=(k:string,p:string,dir?:string)=><input placeholder={p} dir={dir} value={f[k]||''} onChange={e=>setF({...f,[k]:e.target.value})}/>;
 return <div className="spStack">{node}
  <p className="spHint">{manage?'مدیر کل می‌تواند سفارت، کنسولگری یا نمایندگی جدید اضافه کند. شعبه حذف نمی‌شود؛ فقط وقتی پروندهٔ باز ندارد غیرفعال می‌شود.':'شما فقط اطلاعات شعبهٔ خودتان را می‌بینید.'}</p>
  <div className="adminPanel"><div className="panelHead"><h3>شعب و نمایندگی‌های کنسولی</h3>{manage&&<button className="addButton" onClick={()=>setF({...EMPTY})}>+ افزودن</button>}</div>
  {rows.length===0?<Empty/>:<Table><thead><tr><th>نام</th><th>نوع</th><th>کد</th><th>شهر</th><th>کارکنان فعال</th><th>پرونده‌ها</th><th>وضعیت</th>{manage&&<th></th>}</tr></thead><tbody>{rows.map(c=><tr key={c.id}><td>{c.name}<br/><small dir="ltr">{c.nameEn||''}</small></td><td>{TL[c.type]||c.type}{c.parentId&&<small> (زیر {rows.find(x=>x.id===c.parentId)?.name||'سفارت'})</small>}</td><td dir="ltr">{c.code||'—'}</td><td>{c.city}</td><td>{fa(c.staffCount)}</td><td style={{whiteSpace:'normal'}}>{c.requestsByStatus?(Object.keys(c.requestsByStatus).length?Object.entries(c.requestsByStatus).map(([s,n]:any)=>(SL[s]||s)+': '+fa(n)).join('، '):'—'):'—'}</td><td>{c.active?'فعال':'غیرفعال'}</td>{manage&&<td><button onClick={()=>setF({id:c.id,name:c.name,city:c.city,code:c.code||'',type:c.type,namePs:c.namePs||'',nameEn:c.nameEn||'',parentId:c.parentId||'',address:c.address||'',phone:c.phone||'',email:c.email||''})}>ویرایش</button> <button onClick={async()=>{const r=await api('/api/admin/branches','PATCH',{id:c.id,active:!c.active});r.ok?ok('انجام شد.'):err(r.d?.error||'خطا');load()}}>{c.active?'غیرفعال‌سازی':'فعال‌سازی'}</button></td>}</tr>)}</tbody></Table>}</div>
  {manage&&f&&<div className="adminPanel"><div className="panelHead"><h3>{f.id?'ویرایش شعبه':'شعبهٔ جدید'}</h3></div>
   <div className="twoFields">{inp('name','نام (دری)')}{inp('namePs','نام (پشتو)')}{inp('nameEn','Name (English)','ltr')}{inp('city','شهر')}{inp('code','کد کوتاه، مثل MHD','ltr')}
   <select value={f.type} onChange={e=>setF({...f,type:e.target.value,parentId:e.target.value==='EMBASSY'?'':f.parentId})}>{Object.keys(TL).map(k=><option key={k} value={k}>{TL[k]}</option>)}</select>
   <select value={f.parentId||''} disabled={f.type==='EMBASSY'} onChange={e=>setF({...f,parentId:e.target.value})}><option value="">بدون سفارت والد</option>{embassies.filter(x=>x.id!==f.id).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>
   {inp('address','نشانی')}{inp('phone','تلفن','ltr')}{inp('email','ایمیل','ltr')}{inp('timeZone','منطقهٔ زمانی (IANA، مثل Asia/Tehran یا Asia/Kabul)','ltr')}</div>
   <div className="spRow"><button className="btn primary" onClick={save}>ذخیره</button><button className="btn ghost dark" onClick={()=>setF(null)}>انصراف</button></div></div>}</div>}
