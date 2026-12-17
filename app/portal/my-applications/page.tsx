'use client';
import {useCallback,useEffect,useState} from 'react';import Link from 'next/link';
import {REQUEST_STATUS_FA,PAYMENT_STATUS_FA,NEXT_ACTION_FA,type NextAction} from '@/lib/my-applications-core';
type Item={id:string;trackingCode:string;service:string;status:string;statusFa:string;paymentStatus:string;paymentFa:string;createdAt:string;lastChangeAt:string;selectedConsulateName?:string|null;processingConsulateName?:string|null;invoice:{number:string;status:string;amount:number;currency:string;validUntil:string}|null;nextAction:NextAction};
const fa=(n:number)=>Number(n||0).toLocaleString('fa-IR');const d=(s:string)=>new Date(s).toLocaleDateString('fa-IR');
const tone=(s:string)=>s==='REJECTED'?'#b3261e':s==='NEEDS_CORRECTION'?'#b26a00':s==='COMPLETED'||s==='READY_FOR_PICKUP'||s==='ISSUED'?'#1b7f3b':'#0b66c3';
export default function MyApplications(){
 const [items,setItems]=useState<Item[]>([]),[page,setPage]=useState(1),[pages,setPages]=useState(1),[total,setTotal]=useState(0);
 const [q,setQ]=useState(''),[status,setStatus]=useState(''),[pay,setPay]=useState(''),[sort,setSort]=useState('new');
 const [loading,setLoading]=useState(true),[err,setErr]=useState('');
 const load=useCallback(async()=>{setLoading(true);setErr('');try{
  const p=new URLSearchParams({page:String(page),pageSize:'10',sort});if(q)p.set('q',q);if(status)p.set('status',status);if(pay)p.set('pay',pay);
  const r=await fetch('/api/my/applications?'+p);if(r.status===401){location.href='/login';return}
  const j=await r.json();if(!r.ok)throw new Error(j.error||'خطا در دریافت فهرست.');setItems(j.items);setPages(j.pages);setTotal(j.total)
 }catch(e:any){setErr(e.message||'ارتباط با سامانه برقرار نشد.')}finally{setLoading(false)}},[page,q,status,pay,sort]);
 useEffect(()=>{const t=setTimeout(load,q?300:0);return()=>clearTimeout(t)},[load,q]);
 const act=(i:Item)=>{
  if(i.nextAction==='CONTINUE_PAYMENT'||i.nextAction==='REISSUE_INVOICE')return {href:'/pay?trackingCode='+encodeURIComponent(i.trackingCode),primary:true};
  if(i.nextAction==='FIX_DOCUMENTS')return {href:'/documents/'+i.id,primary:true};
  return {href:'/documents/'+i.id,primary:false}};
 return <main className="formPage"><div className="formTop"><Link href="/account">بازگشت</Link><b>درخواست‌های من</b></div>
 <div className="formShell"><div className="formIntro"><h1>درخواست‌های من</h1><p>همهٔ پرونده‌های ثبت‌شده با حساب شما؛ حتی اگر هنوز پرداخت نکرده باشید.</p></div>
 <div className="requestForm" style={{gap:8}}>
  <label>جست‌وجو با کد رهگیری<input dir="ltr" value={q} maxLength={40} onChange={e=>{setPage(1);setQ(e.target.value)}} placeholder="TRK-…"/></label>
  <label>وضعیت پرونده<select value={status} onChange={e=>{setPage(1);setStatus(e.target.value)}}><option value="">همه</option>{Object.entries(REQUEST_STATUS_FA).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
  <label>وضعیت پرداخت<select value={pay} onChange={e=>{setPage(1);setPay(e.target.value)}}><option value="">همه</option>{Object.entries(PAYMENT_STATUS_FA).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
  <label>مرتب‌سازی<select value={sort} onChange={e=>{setPage(1);setSort(e.target.value)}}><option value="new">جدیدترین</option><option value="old">قدیمی‌ترین</option></select></label>
 </div>
 {err&&<div className="errorBox">{err}</div>}
 {loading?<p>در حال بارگذاری…</p>:items.length===0?<div className="formNotice">درخواستی یافت نشد. <Link href="/register">ثبت درخواست جدید</Link></div>:
 <div style={{display:'grid',gap:10}}>{items.map(i=>{const a=act(i);return <div key={i.id} className="documentUploadCard">
  <div className="documentUploadHead"><strong>{i.service}</strong><span style={{color:tone(i.status),fontWeight:700}}>{i.statusFa}</span></div>
  <small dir="ltr">{i.trackingCode}</small>{i.selectedConsulateName&&<div><small>دفتر کنسولی: {i.selectedConsulateName}{i.processingConsulateName&&i.processingConsulateName!==i.selectedConsulateName?` · مرکز پردازش: ${i.processingConsulateName}`:''}</small></div>}
  <small>ثبت: {d(i.createdAt)} — آخرین تغییر: {d(i.lastChangeAt)}</small>
  <small>پرداخت: {i.paymentFa}{i.invoice?` — فاکتور ${i.invoice.number}: ${fa(i.invoice.amount)} ${i.invoice.currency==='IRR'?'ریال':'تومان'}`:''}</small>
  <small>اقدام بعدی: <b>{NEXT_ACTION_FA[i.nextAction]}</b></small>
  <div style={{display:'flex',gap:8,marginTop:6,flexWrap:'wrap'}}>
   {a.primary&&<Link className="btn primary" href={a.href}>{NEXT_ACTION_FA[i.nextAction]}</Link>}
   <Link className="btn" href={'/documents/'+i.id}>جزئیات و مدارک</Link>
  </div></div>})}</div>}
 {pages>1&&<div style={{display:'flex',gap:8,justifyContent:'center',margin:'14px 0'}}>
  <button className="btn" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>قبلی</button><span>صفحهٔ {fa(page)} از {fa(pages)} ({fa(total)} پرونده)</span><button className="btn" disabled={page>=pages} onClick={()=>setPage(p=>p+1)}>بعدی</button></div>}
 </div></main>}
