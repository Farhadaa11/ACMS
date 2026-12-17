import {NextRequest,NextResponse} from 'next/server';import {db} from '@/lib/db';import {requireRole,audit} from '@/lib/auth';import {requestScope} from '@/lib/access';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {resolvePeriod,summarizeRequests,metric,toCsv,toExcelXml,PERIODS} from '@/lib/reports-core';
export const dynamic='force-dynamic';
const ROLES=['SUPER_ADMIN','CONSULAR_ADMIN','DEPT_MANAGER','FINANCE'];
const json=(b:object,s=200)=>NextResponse.json(b,{status:s});
/** گزارش مرکزی. دسترسی: مجوز report.view + همان Scope پرونده‌ها (مرکز/بخش) که برای فهرست پرونده‌ها اعمال می‌شود؛ هیچ پارامتری Scope را باز نمی‌کند. */
export async function GET(req:NextRequest){
 const u=await requireRole(ROLES);if(!u)return json({error:'دسترسی مجاز نیست.'},403);
 const sc=await requestScope(u);if(!sc||!(sc.perms as string[]).includes('report.view'))return json({error:'دسترسی مجاز نیست.'},403);
 const rl=await rateLimitShared('report:'+u.id+':'+clientIp(req),30,10*60_000);if(!rl.ok)return json({error:'تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.'},429);
 const q=req.nextUrl.searchParams;const kind=q.get('period')||'monthly';
 const r=resolvePeriod(kind,new Date(),q.get('from'),q.get('to'));if('error' in r)return json({error:r.error},400);
 const fmt=q.get('format')==='csv'?'csv':q.get('format')==='xls'?'xls':'json';
 if(fmt!=='json'&&!(sc.perms as string[]).includes('export.data'))return json({error:'دسترسی مجاز نیست.'},403);
  const fSvc=(q.get('serviceCode')||'').trim().slice(0,40)||null;
  const fStatus=(q.get('status')||'').trim().slice(0,40)||null;
  const fOffice=(q.get('consulateId')||'').trim().slice(0,64)||null;
  const fProc=(q.get('processingConsulateId')||'').trim().slice(0,64)||null;
  const load=async(from:Date,to:Date)=>{
   const extra:any={};
   if(fSvc)extra.service={...(((sc.where as any).service)||{}),code:fSvc};
   if(fStatus)extra.status=fStatus;
   if(fOffice)extra.consulateId=fOffice;
   if(fProc)extra.processingConsulateId=fProc;
   const where={...sc.where,...extra,createdAt:{gte:from,lt:to}};
   const rows=await db.consularRequest.findMany({where,select:{status:true,consulateId:true,processingConsulateId:true,service:{select:{code:true}}}});
   const pays=await db.payment.findMany({where:{createdAt:{gte:from,lt:to},request:{...sc.where,...extra}},select:{status:true,amount:true,currency:true}});
  // نوبت‌ها فقط در Scope مرکز؛ برای نقش در Scope بخش (بدون ارتباط مستقیم با بخش) گزارش نمی‌شود.
   const appts=(sc.where as any).service?null:await db.appointment.count({where:{createdAt:{gte:from,lt:to},...(sc.consulateId?{consulateId:sc.consulateId}:{})}});
   return{req:summarizeRequests(rows.map(x=>({status:x.status,serviceCode:x.service.code,consulateId:x.consulateId,processingConsulateId:(x as any).processingConsulateId??null}))),pays,appts}};
 const [cur,prev]=await Promise.all([load(r.from,r.to),load(r.prevFrom,r.prevTo)]);
 const pay=(p:{status:string}[])=>({total:p.length,approved:p.filter(x=>x.status==='APPROVED').length,pending:p.filter(x=>x.status==='PENDING').length});
 const amount=(p:{status:string;amount:number;currency:string}[])=>{const o:Record<string,number>={};for(const x of p)if(x.status==='APPROVED')o[x.currency]=(o[x.currency]||0)+x.amount;return o};
 const cp=pay(cur.pays),pp=pay(prev.pays);
  const centerIds=[...new Set([...Object.keys(cur.req.byCenter),...Object.keys(cur.req.byProcessingCenter)].filter(k=>k!=='-'))];
  const centers=centerIds.length?await db.consulate.findMany({where:{id:{in:centerIds}},select:{id:true,name:true}}):[];
 const nm=new Map(centers.map(c=>[c.id,c.name]));
 const body={period:{kind:r.kind,from:r.from.toISOString(),to:r.to.toISOString(),prevFrom:r.prevFrom.toISOString(),prevTo:r.prevTo.toISOString()},
  basis:'پرونده‌ها بر اساس تاریخ ایجاد (cohort) شمرده می‌شوند؛ «تکمیل‌شده» یعنی پرونده‌های همین دوره که اکنون در وضعیت پایانی‌اند.',
  metrics:{applicationsCreated:metric(cur.req.created,prev.req.created),applicationsCompleted:metric(cur.req.completed,prev.req.completed),applicationsPending:metric(cur.req.pending,prev.req.pending),applicationsRejected:metric(cur.req.rejected,prev.req.rejected),missingDocuments:metric(cur.req.missingDocs,prev.req.missingDocs),
   payments:metric(cp.total,pp.total),paymentsApproved:metric(cp.approved,pp.approved),paymentsPending:metric(cp.pending,pp.pending),appointments:cur.appts===null||prev.appts===null?null:metric(cur.appts,prev.appts)},
  approvedAmountByCurrency:amount(cur.pays),
  byService:Object.entries(cur.req.byService).map(([code,count])=>({code,count})).sort((a,b)=>b.count-a.count),
   byCenter:Object.entries(cur.req.byCenter).map(([id,v])=>({id,name:nm.get(id)||'—',...v})).sort((a,b)=>b.count-a.count),
   byProcessingCenter:Object.entries(cur.req.byProcessingCenter).map(([id,v])=>({id,name:nm.get(id)||'—',...v})).sort((a,b)=>b.count-a.count),
   filters:{serviceCode:fSvc,status:fStatus,consulateId:fOffice,processingConsulateId:fProc},
  notTracked:['پرداخت ناموفق (وضعیت FAILED در مدل پرداخت وجود ندارد)','خطای API/سیستم، رویداد امنیتی و ورود (مسیر امنیتی/IT)','گزارش اختصاصی حضور و غیاب (خود حضور در /api/admin/attendance ثبت می‌شود)','دسترس‌پذیری سامانه']};
  await audit(u.id,fmt==='csv'?'REPORT_EXPORT_CSV':fmt==='xls'?'REPORT_EXPORT_XLS':'REPORT_VIEW',r.kind,JSON.stringify({serviceCode:fSvc,status:fStatus,consulateId:fOffice,processingConsulateId:fProc,from:r.from.toISOString(),to:r.to.toISOString()})).catch(()=>{});
 if(fmt==='json')return json(body);
 const rows:unknown[][]=[['گزارش ACMS',r.kind,body.period.from,body.period.to],[],['شاخص','دورهٔ جاری','دورهٔ قبل','رشد٪']];
 for(const [k,m] of Object.entries(body.metrics))if(m)rows.push([k,m.current,m.previous,m.growthPct??'']);
 rows.push([],['خدمت','تعداد']);for(const s of body.byService)rows.push([s.code,s.count]);
  rows.push([],['مرکز (دفتر انتخابی/ارجاع)','ایجاد‌شده','تکمیل‌شده']);for(const c of body.byCenter)rows.push([c.name,c.count,c.completed]);
  rows.push([],['مرکز پردازش','ایجاد‌شده','تکمیل‌شده']);for(const c of body.byProcessingCenter)rows.push([c.name,c.count,c.completed]);
 if(fmt==='xls')return new NextResponse(toExcelXml(rows,'ACMS '+r.kind),{status:200,headers:{'content-type':'application/vnd.ms-excel; charset=utf-8','content-disposition':`attachment; filename="acms-report-${r.kind}.xls"`,'cache-control':'no-store','x-content-type-options':'nosniff'}});
 return new NextResponse(toCsv(rows),{status:200,headers:{'content-type':'text/csv; charset=utf-8','content-disposition':`attachment; filename="acms-report-${r.kind}.csv"`,'cache-control':'no-store'}})}
