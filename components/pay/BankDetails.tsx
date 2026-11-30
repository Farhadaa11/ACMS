'use client';
import {useState} from 'react';
import {groupBy4,type BankInfo} from '@/lib/bank-info-core';

function CopyRow({label,value,shown}:{label:string;value:string;shown:string}){
 const [ok,setOk]=useState(false);
 async function copy(){
  try{await navigator.clipboard.writeText(value)}
  catch{const t=document.createElement('textarea');t.value=value;document.body.appendChild(t);t.select();try{document.execCommand('copy')}catch{}t.remove()}
  setOk(true);setTimeout(()=>setOk(false),1800)}
 return <div className="flex items-center justify-between gap-3 rounded-xl px-4 py-3" style={{background:'rgba(255,255,255,.12)',color:'#fff'}}>
  <div className="min-w-0"><div className="text-xs text-white/70">{label}</div><div dir="ltr" className="mt-1 break-all text-start font-mono text-base tracking-wider sm:text-lg">{shown}</div></div>
  <button type="button" onClick={copy} aria-label={'کپی '+label} className="shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition hover:brightness-110" style={{background:'#d4a84e',color:'#092b58'}}>{ok?'کپی شد ✓':'کپی'}</button>
 </div>}

/** حساب بانکی سفارت برای پرداخت دستی؛ amount مبلغ فاکتور به ریال است. */
export default function BankDetails({bank,amount}:{bank:BankInfo;amount?:number}){
 return <section aria-label="اطلاعات حساب سفارت" className="my-4 overflow-hidden rounded-2xl p-5 text-white shadow-card" style={{background:'linear-gradient(135deg,#092b58,#0d5dbb)',color:'#fff'}}>
  <div className="mb-3 flex items-center justify-between gap-2">
   <div><div className="text-xs text-white/70">به نام</div><div className="text-lg font-extrabold">{bank.holder}</div></div>
   <span className="rounded-full border border-gold/60 px-3 py-1 text-xs text-gold">واریز مستقیم</span>
  </div>
  <div className="grid gap-3">
   {bank.card&&<CopyRow label="شمارهٔ کارت" value={bank.card} shown={groupBy4(bank.card)}/>}
   {bank.iban&&<CopyRow label="شمارهٔ شبا" value={bank.iban} shown={groupBy4(bank.iban)}/>}
  </div>
  {typeof amount==='number'&&amount>0&&<div className="mt-3 rounded-xl px-4 py-3 text-sm" style={{background:'rgba(212,168,78,.18)',color:'#fff'}}>مبلغ قابل پرداخت طبق فاکتور: <b style={{color:'#f0cd7e'}}>{amount.toLocaleString('fa-IR')} ریال</b></div>}
  <ul className="mt-4 list-disc space-y-1 ps-5 text-xs leading-6" style={{color:'rgba(255,255,255,.9)'}}>
   <li>تاریخ و ساعت پرداخت شما مبنای محاسبه است و با فاکتور صادرشده تطبیق داده می‌شود.</li>
   <li>لطفاً دقیقاً مطابق مبلغ اعلام‌شده در فاکتور پرداخت کنید تا خدمات شما سریع و مطمئن انجام شود.</li>
   <li>پس از واریز، شمارهٔ رسید بانکی را در کادر پایین ثبت کنید.</li>
  </ul>
 </section>}
