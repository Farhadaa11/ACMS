'use client';
import {useEffect,useState} from 'react';
import DocumentUploader,{type OcrState} from '@/components/face/DocumentUploader';
// «مدارک هویتی من»: فقط مدارک مرتبط با تابعیت شهروند خواسته می‌شود (افغان / ایرانی / سایر)؛ فهرست مجاز را سرور تعیین می‌کند.
type Doc={id:string;documentType:string;side:string;originalName:string;reviewStatus:string;ocrStatus?:string;reviewNote?:string|null;matches?:Record<string,boolean>};
type Info={nationality:string|null;requirements:{id:string;label:string;anyOf:string[]}[];allowed:{type:string;label:string}[];missing:{id:string;label:string}[];documents:Doc[]};
const STATUS:Record<string,string>={PENDING:'در انتظار بررسی',APPROVED:'تأیید شده',REJECTED:'رد شده',NEEDS_CORRECTION:'نیازمند اصلاح'};
const SIDE:Record<string,string>={FRONT:'روی مدرک / صفحه مشخصات',BACK:'پشت مدرک',VISA_PAGE:'صفحه ویزا / مهر'};
export default function OwnDocumentsPanel({onChanged}:{onChanged?:()=>void}){
 const [info,setInfo]=useState<Info|null>(null);const [type,setType]=useState('');const [side,setSide]=useState('FRONT');const [file,setFile]=useState<File|null>(null);
 const [busy,setBusy]=useState(false);const [msg,setMsg]=useState('');const [ocr,setOcr]=useState<OcrState>({status:'IDLE'});
 async function load(){const r=await fetch('/api/account/identity-docs',{cache:'no-store'});if(!r.ok)return;const j:Info=await r.json();setInfo(j);setType(t=>t||j.allowed[0]?.type||'')}
 useEffect(()=>{load()},[]);
 async function upload(){
  if(!file){setMsg('ابتدا فایل مدرک را انتخاب کنید.');return}
  setBusy(true);setMsg('');setOcr({status:'UPLOADING'});
  try{const f=new FormData();f.set('file',file);f.set('documentType',type);f.set('side',side);
   const r=await fetch('/api/account/identity-docs',{method:'POST',body:f});const j=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(j.error||'بارگذاری ناموفق بود.');
   setOcr({status:j.document?.ocrStatus||'MANUAL_REQUIRED',numberMatch:j.document?.matches?.numberMatch,nameMatch:j.document?.matches?.nameMatch});setFile(null);setMsg('مدرک با رمزنگاری ذخیره شد؛ اطلاعات قابل استخراج با مشخصات ثبت‌شده مقایسه شد و برای تأیید نهایی به کارمند مجاز ارسال گردید.');await load();onChanged?.()}
  catch(e:any){setOcr({status:'IDLE'});setMsg(e.message||'خطا در بارگذاری')}finally{setBusy(false)}}
 async function remove(id:string){if(!confirm('این مدرک حذف شود؟'))return;const r=await fetch('/api/account/identity-docs/'+id,{method:'DELETE'});const j=await r.json().catch(()=>({}));if(!r.ok)setMsg(j.error||'حذف نشد.');else{setMsg('');await load();onChanged?.()}}
 if(!info)return <p>در حال بارگذاری…</p>;
 if(!info.nationality)return <div className="errorBox">تابعیت شما در پروفایل ثبت نشده است؛ ابتدا پروفایل را تکمیل کنید تا مدارک مناسب خواسته شود.</div>;
 return <section className="requestForm" style={{gap:12}}>
  <div className="full"><b>مدارک مورد نیاز شما</b>
   <ul style={{margin:'6px 0',paddingInlineStart:18,lineHeight:1.9}}>{info.requirements.map(r=>{const miss=info.missing.some(m=>m.id===r.id);return <li key={r.id} style={{color:miss?'#a34b24':'#167447'}}>{miss?'✗':'✓'} {r.label}</li>})}</ul>
   {info.missing.length===0?<small style={{color:'#167447'}}>همهٔ مدارک لازم ارسال شده است؛ وضعیت بررسی را در جدول زیر ببینید.</small>:<small style={{color:'#68758a'}}>فقط مدارک مرتبط با تابعیت شما خواسته می‌شود.</small>}</div>
  <label>نوع مدرک<select value={type} onChange={e=>setType(e.target.value)}>{info.allowed.map(a=><option key={a.type} value={a.type}>{a.label}</option>)}</select></label>
  <label>صفحه مدرک<select value={side} onChange={e=>setSide(e.target.value)}>{Object.entries(SIDE).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
  <DocumentUploader value={file} onChange={f=>{setFile(f);setOcr({status:'IDLE'})}} disabled={busy} ocr={ocr}/>
  <button type="button" className="btn primary" disabled={busy||!file||!type} onClick={upload}>بارگذاری امن مدرک</button>
  {msg&&<p className="full" role="status" style={{fontSize:13,color:msg.includes('ذخیره شد')?'#167447':'#a34b24'}}>{msg}</p>}
  <div className="full">{info.documents.length?<div className="tableWrap"><table><thead><tr><th>مدرک</th><th>صفحه</th><th>وضعیت</th><th></th></tr></thead><tbody>{info.documents.map(d=><tr key={d.id}><td>{info.allowed.find(a=>a.type===d.documentType)?.label||d.documentType}</td><td>{SIDE[d.side]||d.side}</td><td>{STATUS[d.reviewStatus]||d.reviewStatus}{d.ocrStatus&&<><br/><small>OCR: {d.ocrStatus==='EXTRACTED'?'اطلاعات استخراج شد':d.ocrStatus==='MANUAL_REQUIRED'?'نیازمند بررسی دستی':'خطا'}</small></>}{d.matches&&Object.keys(d.matches).length>0&&<small style={{display:'block'}}>{Object.entries(d.matches).map(([k,v])=>`${({nameMatch:'نام',fatherNameMatch:'نام پدر',numberMatch:'شماره مدرک',birthDateMatch:'تاریخ تولد'} as any)[k]}: ${v?'مطابق':'مغایر'}`).join(' · ')}</small>}{d.reviewNote?<><br/><small>{d.reviewNote}</small></>:null}</td><td><a href={'/api/account/identity-docs/'+d.id} target="_blank" rel="noreferrer">مشاهده</a>{d.reviewStatus!=='APPROVED'&&<> · <button type="button" onClick={()=>remove(d.id)}>حذف</button></>}</td></tr>)}</tbody></table></div>:<small>هنوز مدرکی بارگذاری نشده است.</small>}</div>
 </section>}
