import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {requireRole,audit} from '@/lib/auth';import {requestScope} from '@/lib/access';
import {buildStamp,renderCaseSheet,type Stamp} from '@/lib/case-sheet-core';
import {existsSync} from 'node:fs';import {join} from 'node:path';
export const dynamic='force-dynamic';
const ROLES=['SUPER_ADMIN','CONSULAR_ADMIN','DEPT_MANAGER','OFFICER','PASSPORT_OFFICER','MEDIA_OFFICER','MARRIAGE_OFFICER','STUDENT_OFFICER','DOCUMENTS_OFFICER'];
const json=(b:object,s=200)=>NextResponse.json(b,{status:s});
/** برگهٔ A4 راست‌چین پرونده با مهرهای الکترونیکی؛ همهٔ مهرها از رکوردهای واقعی DB ساخته می‌شوند (نه ورودی کاربر). مرورگر: چاپ ← ذخیره به PDF. */
export async function GET(req:NextRequest){
 const u=await requireRole(ROLES);if(!u)return json({error:'دسترسی مجاز نیست.'},403);
 const sc=await requestScope(u);const perms=(sc?.perms??[]) as string[];
 if(!sc||!(perms.includes('case.review')||perms.includes('case.approve')||perms.includes('finance.view')))return json({error:'دسترسی مجاز نیست.'},403);
 const id=req.nextUrl.searchParams.get('id')||'';if(!id||id.length>64)return json({error:'درخواست نامعتبر است.'},400);
 const r=await db.consularRequest.findFirst({where:{id,...sc.where},include:{service:{select:{title:true,departmentId:true}},archive:true,issuance:true,approvals:{where:{status:'APPROVED'},orderBy:{decidedAt:'asc'}}}});
 if(!r)return json({error:'پرونده یافت نشد یا خارج از دسترسی شماست.'},404);
 const key=process.env.ESIGN_PRIVATE_KEY_PEM||null;
 const dept=r.service.departmentId?(await db.department.findUnique({where:{id:r.service.departmentId},select:{title:true}}))?.title:undefined;
 const names=async(ids:(string|null|undefined)[])=>{const list=[...new Set(ids.filter(Boolean) as string[])];const us=list.length?await db.user.findMany({where:{id:{in:list}},select:{id:true,fullName:true}}):[];return new Map(us.map(x=>[x.id,x.fullName]))};
 const stamps:Stamp[]=[];
 const pay=await db.payment.findFirst({where:{requestId:r.id,status:'APPROVED'},orderBy:{createdAt:'desc'},include:{invoice:{select:{number:true,convertedAmount:true,convertedCurrency:true,status:true}}}});
 if(pay){
  const au=await db.auditLog.findFirst({where:{action:'PAYMENT_APPROVED',target:pay.reference},orderBy:{createdAt:'desc'},select:{createdAt:true,userId:true}});
  const who=(await names([au?.userId])).get(au?.userId??'')||pay.approvedBy||'—';
  if(au)stamps.push(buildStamp({kind:'FINANCE_PAID',caseRef:r.trackingCode,actorName:who,actorId:au.userId??'—',at:au.createdAt,department:'امور مالی',fields:{'شمارهٔ فاکتور':pay.invoice?.number??'—','مبلغ پرداخت‌شده (ریال)':pay.amount,'وضعیت پرداخت':'PAID'}},key));
 }
 const nm=await names([...r.approvals.map(a=>a.decidedById),r.archive?.archivedById,r.issuance?.issuedById]);
 for(const a of r.approvals)if(a.decidedAt&&a.decidedById)stamps.push(buildStamp({kind:'CASE_APPROVED',caseRef:r.trackingCode,actorName:nm.get(a.decidedById)||'—',actorId:a.decidedById,at:a.decidedAt,department:dept,fields:{'وضعیت تأییدشده':a.toStatus}},key));
 if(r.archive)stamps.push(buildStamp({kind:'CASE_ARCHIVED',caseRef:r.trackingCode,actorName:nm.get(r.archive.archivedById)||'—',actorId:r.archive.archivedById,at:r.archive.archivedAt,fields:{'شمارهٔ بایگانی':r.archive.archiveNumber}},key));
 if(r.issuance)stamps.push(buildStamp({kind:'CASE_ISSUED',caseRef:r.trackingCode,actorName:nm.get(r.issuance.issuedById)||'—',actorId:r.issuance.issuedById,at:r.issuance.issuedAt,fields:{'شمارهٔ سند':r.issuance.documentNumber}},key));
 // لوگو فقط اگر فایل مرجع موجود باشد درج می‌شود؛ تأیید رسمی‌بودن آن با سازمان است.
 const logoUrl=existsSync(join(process.cwd(),'public/images/emblem-original.png'))?'/images/emblem-original.png':null;
  const html=renderCaseSheet({trackingCode:r.trackingCode,serviceTitle:r.service.title,applicantName:r.applicantName,status:r.status,createdAt:r.createdAt,invoice:pay?.invoice?{number:pay.invoice.number,amount:pay.invoice.convertedCurrency==='IRR'?pay.invoice.convertedAmount:pay.invoice.convertedAmount*10,currency:'IRR',status:pay.invoice.status}:null,stamps,logoUrl,generatedAt:new Date()});
  const escW=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const wmText=`ACMS — استفادهٔ رسمی · ${escW(String((u as any).username??u.id))} · ${new Date().toISOString().slice(0,16).replace('T',' ')} · ${escW(r.trackingCode)}`;
  const wmHtml=`<div aria-hidden="true" style="position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden">${Array.from({length:12},(_,i)=>`<div style="position:absolute;top:${i*11}%;left:-10%;width:130%;transform:rotate(-24deg);text-align:center;font-size:15px;color:rgba(120,20,20,.13);font-weight:700;white-space:nowrap">${wmText}</div>`).join('')}</div>`;
  const stampedHtml=html.includes('</body>')?html.replace('</body>',wmHtml+'</body>'):html;
  await audit(u.id,'CASE_SHEET_VIEWED',r.trackingCode).catch(()=>{});
  return new NextResponse(stampedHtml,{status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}
