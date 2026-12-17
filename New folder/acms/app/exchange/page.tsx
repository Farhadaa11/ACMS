'use client';import {useEffect,useMemo,useState} from 'react';import Link from 'next/link';
const CUR:Record<string,string>={IRT:'تومان',AFN:'افغانی',USD:'دلار'};
const STEPS=['حساب بسازید و هویت‌تان با عکس و چهره تأیید می‌شود.','مبلغ و ارز را وارد کنید؛ نرخ و کارمزد همان لحظه نشان داده می‌شود.','کارشناس سفارت مدارک اقامت و تطبیق (تحریم/AML) را بررسی می‌کند.','مدیر مالی تأیید نهایی می‌دهد؛ شریک دارای مجوز انتقال را اجرا می‌کند.','با کد رهگیری و پیام، وضعیت را دنبال کنید.'];
const inp='w-full rounded-xl border border-line bg-[#fbfdff] p-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/25 read-only:bg-soft';
const lab='mb-1 block text-xs text-muted';
export default function Exchange(){
 const [dir,setDir]=useState<'IR_TO_AF'|'AF_TO_IR'>('IR_TO_AF');const from=dir==='IR_TO_AF'?'IRT':'AFN',to=dir==='IR_TO_AF'?'AFN':'IRT';
 const [amount,setAmount]=useState('');const [q,setQ]=useState<any>(null);const [qErr,setQErr]=useState('');
 const [f,setF]=useState({name:'',bank:'بانک ملی افغانستان',account:'',phone:'',source:'حقوق/درآمد کاری',purpose:''});
 const [msg,setMsg]=useState<{ok:boolean;t:string}|null>(null);const [busy,setBusy]=useState(false);
 const idem=useMemo(()=>crypto.randomUUID(),[amount,dir,f.name,f.account]);
 useEffect(()=>{setQ(null);setQErr('');if(!amount)return;const h=setTimeout(async()=>{const r=await fetch(`/api/transfers?from=${from}&to=${to}&amount=${encodeURIComponent(amount)}`);const j=await r.json();r.ok?setQ(j):setQErr(j.error)},350);return()=>clearTimeout(h)},[amount,from,to]);
 async function submit(){setBusy(true);setMsg(null);
  const r=await fetch('/api/transfers',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({direction:dir,sendCur:from,receiveCur:to,amount,idemKey:idem,receiver:{name:f.name,bank:f.bank,account:f.account||undefined,phone:f.phone},source:f.source,purpose:f.purpose})});
  const j=await r.json();setBusy(false);if(r.status===401){location.href='/login?next=/exchange';return}
  setMsg(r.ok?{ok:true,t:'ثبت شد. کد رهگیری: '+j.ref+' — پس از بررسی تطبیق و تأیید مالی اجرا می‌شود.'}:{ok:false,t:j.error})}
 const set=(k:string)=>(e:any)=>setF({...f,[k]:e.target.value});
 return <main dir="rtl" className="min-h-screen bg-gradient-to-b from-[#eef3fa] to-white font-sans text-ink">
  <header className="bg-gradient-to-l from-navy to-brand py-6 text-white"><div className="mx-auto flex w-[min(1180px,calc(100%-40px))] flex-wrap items-center justify-between gap-3">
   <div><h1 className="m-0 text-2xl font-extrabold">صرافی و انتقال پول</h1><small className="opacity-80">ایران ⇄ افغانستان · از طریق شرکای دارای مجوز</small></div>
   <Link href="/" className="rounded-lg bg-white/15 px-4 py-2 text-sm hover:bg-white/25">بازگشت به صفحهٔ اصلی</Link></div></header>
  <div className="mx-auto grid w-[min(1180px,calc(100%-40px))] gap-6 py-8 md:grid-cols-[1.1fr_.9fr]">
   <section className="rounded-2xl border border-line bg-white p-6 shadow-card"><h2 className="mb-4 text-lg font-bold text-navy">درخواست انتقال</h2>
    <div className="mb-3 grid grid-cols-[1fr_130px] gap-3"><div><label className={lab}>مسیر</label><select className={inp} value={dir} onChange={e=>{setDir(e.target.value as any);setAmount('')}}><option value="IR_TO_AF">ایران ← افغانستان</option><option value="AF_TO_IR">افغانستان ← ایران</option></select></div><div><label className={lab}>ارز ارسال</label><input className={inp} value={CUR[from]} readOnly/></div></div>
    <div className="mb-3 grid grid-cols-[1fr_130px] gap-3"><div><label className={lab}>مبلغ ارسال ({CUR[from]})</label><input className={inp} inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="مثلاً 5000000"/></div><div><label className={lab}>ارز دریافت</label><input className={inp} value={CUR[to]} readOnly/></div></div>
    {qErr&&<div className="my-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">{qErr}</div>}
    {q&&<div className="mb-4 grid gap-2 rounded-xl bg-soft p-4 text-sm"><div className="flex justify-between"><span>نرخ</span><b dir="ltr">{q.rate}</b></div><div className="flex justify-between"><span>کارمزد ({CUR[from]})</span><b dir="ltr">{q.fee}</b></div><div className="flex items-center justify-between"><span>گیرنده دریافت می‌کند</span><span dir="ltr" className="text-xl font-extrabold text-navy">{q.receive} {CUR[to]}</span></div></div>}
    <div className="mb-3 grid gap-3 sm:grid-cols-2"><div><label className={lab}>نام کامل گیرنده</label><input className={inp} value={f.name} onChange={set('name')}/></div><div><label className={lab}>تماس گیرنده</label><input className={inp} dir="ltr" value={f.phone} onChange={set('phone')}/></div></div>
    <div className="mb-3 grid gap-3 sm:grid-cols-2"><div><label className={lab}>بانک گیرنده</label><select className={inp} value={f.bank} onChange={set('bank')}><option>بانک ملی افغانستان</option><option>بانک ملی ایران</option><option>دریافت نقدی</option></select></div><div><label className={lab}>شمارهٔ حساب گیرنده</label><input className={inp} dir="ltr" value={f.account} onChange={set('account')}/></div></div>
    <div className="mb-3"><label className={lab}>منشأ وجه</label><select className={inp} value={f.source} onChange={set('source')}><option>حقوق/درآمد کاری</option><option>پس‌انداز</option><option>فروش دارایی</option><option>کمک خانوادگی</option><option>سایر</option></select></div>
    <div className="mb-3"><label className={lab}>هدف از انتقال</label><textarea className={inp} rows={2} value={f.purpose} onChange={set('purpose')}/></div>
    {msg&&<div className={'my-2 rounded-xl p-3 text-sm '+(msg.ok?'bg-green-50 text-green-800':'bg-red-50 text-red-800')}>{msg.t}</div>}
    <button className="w-full rounded-xl bg-navy p-3.5 font-bold text-white transition hover:bg-brand disabled:cursor-not-allowed disabled:opacity-50" disabled={busy||!q||!f.name||!f.phone||f.purpose.length<3} onClick={submit}>{busy?'در حال ثبت…':'ثبت درخواست انتقال'}</button>
    <p className="mt-4 border-t border-dashed border-line pt-3 text-xs leading-7 text-muted">این سامانه وجه نگه نمی‌دارد؛ فقط هویت و مدارک را تأیید و درخواست را به شریک دارای مجوز ارجاع می‌دهد. اجرا منوط به بررسی تطبیق و تأیید مالی است و ممکن است رد شود.</p></section>
   <aside className="h-fit rounded-2xl border border-line bg-white p-6 shadow-card"><h2 className="mb-4 text-lg font-bold text-navy">مراحل کار</h2>
    <ol className="m-0 grid list-none gap-4 p-0">{STEPS.map((s,i)=><li key={s} className="flex items-start gap-3 text-[13px] leading-7"><span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-gold font-bold text-white">{(i+1).toLocaleString('fa-IR')}</span><span>{s}</span></li>)}</ol>
    <p className="mt-4 border-t border-dashed border-line pt-3 text-xs leading-7 text-muted">افتتاح حساب در بانک‌های مقصد: از خدمت «افتتاح حساب بانکی» در پنل شهروند استفاده کنید. مدارک اقامت (کارت آمایش، پاسپورت خانوار و…) باید معتبر باشند.</p></aside>
  </div>
  <footer className="py-6 text-center text-xs text-muted">طراحی و توسعه: <b className="text-navy">فرهاد علیزهی</b></footer></main>}
