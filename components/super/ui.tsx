'use client';import {useState} from 'react';
export const api=async(u:string,m='GET',b?:any)=>{try{const r=await fetch(u,{method:m,headers:b?{'content-type':'application/json'}:undefined,body:b?JSON.stringify(b):undefined});const d=await r.json().catch(()=>null);return{ok:r.ok,status:r.status,d}}catch{return{ok:false,status:0,d:{error:'خطای شبکه'}}}};
export const fa=(n:number|null|undefined)=>n==null?'—':n.toLocaleString('fa-IR');export const dt=(s:any)=>s?new Date(s).toLocaleString('fa-IR'):'—';
export const usd=(c:number|null|undefined)=>c==null?'—':(c/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' $';
export function useMsg(){const [m,setM]=useState<{t:'ok'|'err';s:string}|null>(null);return{m,ok:(s:string)=>setM({t:'ok',s}),err:(s:string)=>setM({t:'err',s}),clear:()=>setM(null),node:m?<p className={m.t==='ok'?'successMsg':'errorBox'} role="status">{m.s}</p>:null}}
export const Loading=()=><div className="spLoading" role="status">در حال بارگذاری…</div>;
export const Empty=({t='موردی ثبت نشده است.'}:{t?:string})=><div className="noRows">{t}</div>;
export const Table=({children}:{children:React.ReactNode})=><div className="tableWrap" tabIndex={0}><table>{children}</table></div>;
export function MediaPicker({value,onChange,label}:{value:string|null;onChange:(id:string|null)=>void;label:string}){
 const [alt,setAlt]=useState('');const [busy,setBusy]=useState(false);const [e,setE]=useState('');
 async function up(f:File|undefined){if(!f)return;if(alt.trim().length<3){setE('ابتدا متن جایگزین (alt) را بنویسید.');return}setBusy(true);setE('');const fd=new FormData();fd.set('file',f);fd.set('alt',alt);const r=await fetch('/api/admin/media',{method:'POST',body:fd});const d=await r.json().catch(()=>null);setBusy(false);if(r.ok){onChange(d.id);setAlt('')}else setE(d?.error||'آپلود ناموفق')}
 return <div className="mediaPick"><b>{label}</b>{value&&<div className="mpPrev"><img src={'/api/media/'+value} alt="" height={48}/><button type="button" onClick={()=>onChange(null)}>حذف</button></div>}
  <input placeholder="متن جایگزین (alt) — الزامی" value={alt} onChange={x=>setAlt(x.target.value)}/><input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={x=>up(x.target.files?.[0])}/>{busy&&<small>در حال آپلود و بهینه‌سازی…</small>}{e&&<small className="errTxt">{e}</small>}</div>}
