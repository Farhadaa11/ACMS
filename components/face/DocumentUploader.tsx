'use client';
import {useEffect,useRef,useState} from 'react';
// انتخاب مدرک: اسکن با دوربین (دوربین پشت گوشی)، عکس از گالری، یا PDF؛ پیش‌نمایش، حذف/جایگزینی پیش از ارسال و نمایش وضعیت OCR.
// اعتبارسنجی اینجا فقط راحتی کاربر است؛ مرجع تصمیم، سرور است (lib/upload-guard.ts).
export type OcrState={status:'IDLE'|'UPLOADING'|'EXTRACTED'|'MANUAL_REQUIRED'|'ERROR';numberMatch?:boolean|null;nameMatch?:boolean|null};
const MAX=5*1024*1024;const OK=['image/jpeg','image/png','application/pdf'];
const OCR_TEXT:Record<OcrState['status'],string>={IDLE:'',UPLOADING:'در حال بارگذاری و پردازش OCR…',EXTRACTED:'OCR: اطلاعات مدرک استخراج شد.',MANUAL_REQUIRED:'OCR: استخراج خودکار انجام نشد؛ کارمند مدرک را دستی بررسی می‌کند.',ERROR:'OCR: خطای فنی در پردازش رخ داد (به مدرک شما مربوط نیست). می‌توانید تصویر واضح‌تری جایگزین کنید و دوباره بفرستید؛ در غیر این صورت کارمند مدرک را دستی بررسی می‌کند.'};
export default function DocumentUploader({value,onChange,disabled,ocr}:{value:File|null;onChange:(f:File|null)=>void;disabled?:boolean;ocr?:OcrState}){
 const cam=useRef<HTMLInputElement>(null),img=useRef<HTMLInputElement>(null),pdf=useRef<HTMLInputElement>(null);
 const [err,setErr]=useState('');const [url,setUrl]=useState<string|null>(null);
 useEffect(()=>{if(!value){setUrl(null);return}const u=URL.createObjectURL(value);setUrl(u);return()=>URL.revokeObjectURL(u)},[value]);
 function pick(f:File|undefined,from:'img'|'pdf'|'cam'){
  setErr('');if(!f)return;
  if(!OK.includes(f.type)){setErr('فقط JPEG، PNG یا PDF پذیرفته می‌شود.');return}
  if(from==='pdf'&&f.type!=='application/pdf'){setErr('فایل انتخاب‌شده PDF نیست.');return}
  if(f.size>MAX){setErr('حجم فایل بیش از ۵ مگابایت است.');return}
  onChange(f)}
 const isPdf=value?.type==='application/pdf';
 const btn:React.CSSProperties={flex:'1 1 140px'};
 return <div className="full" style={{display:'grid',gap:10}}>
  <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
   <button type="button" className="btn" style={btn} disabled={disabled} onClick={()=>cam.current?.click()}>📷 اسکن با دوربین</button>
   <button type="button" className="btn" style={btn} disabled={disabled} onClick={()=>img.current?.click()}>🖼️ آپلود عکس (JPG/PNG)</button>
   <button type="button" className="btn" style={btn} disabled={disabled} onClick={()=>pdf.current?.click()}>📄 آپلود PDF</button>
  </div>
  <input ref={cam} type="file" accept="image/jpeg,image/png" capture="environment" hidden onChange={e=>{pick(e.target.files?.[0],'cam');e.target.value=''}}/>
  <input ref={img} type="file" accept="image/jpeg,image/png" hidden onChange={e=>{pick(e.target.files?.[0],'img');e.target.value=''}}/>
  <input ref={pdf} type="file" accept="application/pdf" hidden onChange={e=>{pick(e.target.files?.[0],'pdf');e.target.value=''}}/>
  <small style={{color:'#68758a'}}>حداکثر ۵ مگابایت؛ PDF حداکثر ۱۰ صفحه. تصویر را صاف، کامل و بدون انعکاس نور بگیرید.</small>
  {err&&<p role="alert" style={{color:'#a34b24',fontSize:13,margin:0}}>{err}</p>}
  {value&&url&&<div style={{border:'1px solid #d8dee8',borderRadius:10,padding:10,display:'grid',gap:8}} aria-label="پیش‌نمایش مدرک">
   {isPdf?<div style={{display:'flex',alignItems:'center',gap:10}}><span style={{fontSize:34}}>📄</span><div><b style={{wordBreak:'break-all'}}>{value.name}</b><br/><small>{(value.size/1024).toFixed(0)} کیلوبایت · PDF</small></div></div>
    :<img src={url} alt="پیش‌نمایش مدرک" style={{maxWidth:'100%',maxHeight:280,objectFit:'contain',borderRadius:6,justifySelf:'center'}}/>}
   <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
    <button type="button" className="btn" disabled={disabled} onClick={()=>(isPdf?pdf:img).current?.click()}>جایگزینی فایل</button>
    <button type="button" className="btn" disabled={disabled} onClick={()=>{onChange(null);setErr('')}}>حذف</button>
   </div></div>}
  {ocr&&ocr.status!=='IDLE'&&<div role="status" style={{fontSize:13,color:ocr.status==='ERROR'?'#a34b24':'#167447'}}>{OCR_TEXT[ocr.status]}
   {ocr.status==='EXTRACTED'&&<>{ocr.numberMatch===false&&<div style={{color:'#a34b24'}}>⚠ شمارهٔ مدرک با شمارهٔ واردشده یکسان نیست.</div>}{ocr.nameMatch===false&&<div style={{color:'#a34b24'}}>⚠ نام روی مدرک با نام واردشده یکسان نیست.</div>}</>}
   {(ocr.status==='ERROR'||ocr.status==='MANUAL_REQUIRED')&&<div>برای تلاش دوباره، «جایگزینی فایل» را بزنید و تصویر صاف‌تر و واضح‌تری (بدون سایه و انعکاس) انتخاب کنید.</div>}</div>}
 </div>}
