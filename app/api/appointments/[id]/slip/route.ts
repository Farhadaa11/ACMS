import {NextRequest,NextResponse} from 'next/server';import {existsSync} from 'node:fs';import {join} from 'node:path';
import {db} from '@/lib/db';import {getSession,audit} from '@/lib/auth';import {signPayload} from '@/lib/esign-core';import {verificationCode} from '@/lib/esign-core';
import {visitChecklist,requiresAppointment} from '@/lib/consular-units-core';
export const dynamic='force-dynamic';
const esc=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
/** برگهٔ نوبت امضاشده (قابل چاپ). لوگو: public/images/mofa-logo.png اگر گذاشته شده باشد، وگرنه نشان فعلی سامانه. فقط صاحب نوبت. */
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;const s=await getSession();if(!s||s.role!=='CITIZEN')return NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
 const key=process.env.ESIGN_PRIVATE_KEY_PEM;if(!key)return NextResponse.json({error:'امضای الکترونیکی پیکربندی نشده است؛ برگهٔ بدون امضا صادر نمی‌شود.'},{status:503});
 const ap=await db.appointment.findFirst({where:{id,userId:s.id},include:{consulate:{select:{name:true,address:true,code:true}}}});
 if(!ap)return NextResponse.json({error:'نوبت یافت نشد.'},{status:404});
 const rq=ap.requestId?await db.consularRequest.findFirst({where:{id:ap.requestId,userId:s.id},include:{service:{select:{code:true,title:true}}}}):null;
 const svcCode=rq?.service.code??'',svcTitle=rq?.service.title??'—';
 const issuedAt=new Date().toISOString(),signerName=process.env.ESIGN_SIGNER_NAME||'مدیر کنسولی',signerTitle=process.env.ESIGN_SIGNER_TITLE||'مدیر کنسولگری';
 const token=signPayload({v:1,kind:'APPOINTMENT_SLIP',ref:ap.reference,issuedAt,issuer:ap.consulate.name,signerName,signerTitle,
  data:{service:svcCode||null,tracking:rq?.trackingCode??null,startsAt:ap.startsAt.toISOString(),endsAt:ap.endsAt.toISOString(),center:ap.consulate.code??null}},key);
 const code=verificationCode(token.split('.')[2]);
 const base=(process.env.APP_URL||req.nextUrl.origin).replace(/\/$/,'');
 const logo=existsSync(join(process.cwd(),'public','images','mofa-logo.png'))?'/images/mofa-logo.png':'/images/emblem.png';
 const items=visitChecklist(svcCode).map(x=>`<li>${esc(x)}</li>`).join('');
 const when=new Intl.DateTimeFormat('fa-IR',{dateStyle:'full',timeStyle:'short',timeZone:'Asia/Tehran'}).format(ap.startsAt);
 await audit(s.id,'APPOINTMENT_SLIP_ISSUED',ap.reference,code).catch(()=>{});
 const html=`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>برگهٔ نوبت ${esc(ap.reference)}</title>
<style>body{font-family:Tahoma,Vazirmatn,sans-serif;margin:0;background:#f3f4f6;color:#111}.p{max-width:760px;margin:16px auto;background:#fff;border:2px solid #14532d;padding:24px}
.h{display:flex;align-items:center;gap:16px;border-bottom:2px solid #14532d;padding-bottom:12px}.h img{width:84px;height:84px;object-fit:contain}.h h1{font-size:18px;margin:0}.h p{margin:2px 0;font-size:13px;color:#444}
table{width:100%;border-collapse:collapse;margin:14px 0}td{border:1px solid #ccc;padding:8px;font-size:14px}td:first-child{background:#f9fafb;width:30%;font-weight:bold}
.sig{display:flex;justify-content:space-between;gap:16px;margin-top:18px;border-top:1px dashed #888;padding-top:12px;font-size:13px}.code{font-family:monospace;direction:ltr;font-size:16px;letter-spacing:1px}
.tok{direction:ltr;font-size:9px;word-break:break-all;color:#555;margin-top:8px}@media print{body{background:#fff}.p{margin:0;border:2px solid #000}.no{display:none}}</style></head><body><div class="p">
<div class="h"><img src="${logo}" alt="لوگو"><div><h1>وزارت امور خارجه — امارت اسلامی افغانستان</h1><p>${esc(ap.consulate.name)}</p><p>برگهٔ نوبت حضوری</p></div></div>
<table><tr><td>شمارهٔ نوبت</td><td>${esc(ap.reference)}</td></tr><tr><td>خدمت</td><td>${esc(svcTitle)}</td></tr>${rq?`<tr><td>کد پیگیری پرونده</td><td>${esc(rq.trackingCode)}</td></tr>`:''}
<tr><td>زمان</td><td>${esc(when)}</td></tr><tr><td>نشانی مرکز</td><td>${esc(ap.consulate.address||'—')}</td></tr></table>
<h3>همراه بیاورید</h3><ul>${items}</ul>${requiresAppointment(svcCode)?'<p>در ورودی، تشخیص چهره و اثر انگشت انجام می‌شود؛ بدون نوبت معتبر و تأیید بیومتریک ورود ممکن نیست.</p>':''}
<div class="sig"><div><b>${esc(signerName)}</b><br>${esc(signerTitle)}<br>امضای الکترونیکی سازمانی</div><div>کد بررسی:<br><span class="code">${esc(code)}</span><br>بررسی اصالت:<br><span class="tok">${esc(base)}/api/verify?t=…</span></div></div>
<div class="tok">${esc(token)}</div><p class="no"><button onclick="print()">چاپ</button></p></div></body></html>`;
 return new NextResponse(html,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}})}
