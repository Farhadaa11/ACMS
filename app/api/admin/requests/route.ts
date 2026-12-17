import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';import {paymentRequiredAmount} from '@/lib/payment-core';import {pickTariff} from '@/lib/tariff-core';
import {db} from '@/lib/db';
import {requireRole,audit} from '@/lib/auth';
import {requestScope,FINAL_STATUSES} from '@/lib/access';
import {REQUEST_STATUSES,canMoveRequest,needsSecondApproval,finalPaymentOk} from '@/lib/request-status';
import {slaState} from '@/lib/sla';
import {blockedByIdentityReview} from '@/lib/face-review-core';
import {applyStatus,twoPersonEnabled,paymentRequiredBeforeFinal} from '@/lib/request-workflow';

const ROLES=['SUPER_ADMIN','CONSULAR_ADMIN','DEPT_MANAGER','OFFICER','PASSPORT_OFFICER','MEDIA_OFFICER','MARRIAGE_OFFICER','STUDENT_OFFICER','DOCUMENTS_OFFICER','FINANCE'];
const json=(body:object,status=200)=>NextResponse.json(body,{status});
const no=()=>json({error:'دسترسی مجاز نیست.'},403);
const weekend=()=>(process.env.SLA_WEEKEND??'5').split(',').map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=6);

export async function GET(req:NextRequest){
 const u=await requireRole(ROLES);if(!u)return no();
 const sc=await requestScope(u);if(!sc)return no();
 // خواندن صف مستلزم مجوز است (همانند PATCH): case.review برای صف پرونده‌ها؛ finance.view فقط برای نظارت مالی در محدودهٔ دسترسی.
 const perms=(sc.perms??[]) as string[];
 if(!perms.includes('case.review')&&!perms.includes('finance.view'))return no();
 const qp=req.nextUrl.searchParams;
 const code=qp.get('service');
 const where:any=code?{...sc.where,service:{...(sc.where.service||{}),code}}:{...sc.where};
 const q=(qp.get('q')||'').trim().slice(0,80);if(q){const scopeOr=where.OR;delete where.OR;where.AND=[...(scopeOr?[{OR:scopeOr}]:[]),{OR:[{trackingCode:{contains:q}},{applicantName:{contains:q}}]}]}
 const st=qp.get('status');if(st&&REQUEST_STATUSES.includes(st as any))where.status=st;
 const officeId=(qp.get('consulateId')||'').slice(0,64);if(officeId)where.consulateId=officeId;
 const procId=(qp.get('processingConsulateId')||'').slice(0,64);if(procId)where.processingConsulateId=procId;
 const fromD=qp.get('from')?new Date(qp.get('from') as string):null,toD=qp.get('to')?new Date(qp.get('to') as string):null;
 if((fromD&&!Number.isNaN(+fromD))||(toD&&!Number.isNaN(+toD)))where.createdAt={...((fromD&&!Number.isNaN(+fromD))?{gte:fromD}:{}),...((toD&&!Number.isNaN(+toD))?{lte:toD}:{})};
 // پرونده تا تأیید مالی در صف اجرایی بخش‌ها ظاهر نمی‌شود؛ مالیه و مدیران ارشد امکان نظارت دارند.
 if(!['SUPER_ADMIN','CONSULAR_ADMIN','FINANCE'].includes(u.role))where.paymentStatus='PAID';
 const rows=await db.consularRequest.findMany({where,include:{service:{select:{title:true,code:true,fee:true,estimatedDays:true}}},orderBy:{createdAt:'desc'},take:200});
 const now=new Date(),wk=weekend();
 // فیلد sla به پاسخ افزوده شده است؛ فیلدهای قبلی بدون تغییرند
 // D-02: FINANCE list rows are whitelisted financial references only (no formData, phone, nationalId, notes, identityReview, user linkage).
 if(u.role==='FINANCE')return json(rows.map(r=>({id:r.id,trackingCode:r.trackingCode,applicantName:r.applicantName,status:r.status,paymentStatus:r.paymentStatus,createdAt:r.createdAt,updatedAt:(r as any).updatedAt,service:r.service,sla:slaState({createdAt:r.createdAt,estimatedDays:r.service.estimatedDays,status:r.status,now,weekend:wk})})));
 const officeIds=[...new Set(rows.flatMap(r=>[r.consulateId,(r as any).processingConsulateId]).filter(Boolean))] as string[];
 const officeRows=officeIds.length?await db.consulate.findMany({where:{id:{in:officeIds}},select:{id:true,name:true}}):[];const officeName=new Map(officeRows.map(c=>[c.id,c.name]));
 return json(rows.map(r=>({...r,consulateName:r.consulateId?officeName.get(r.consulateId)??null:null,processingConsulateName:(r as any).processingConsulateId?officeName.get((r as any).processingConsulateId)??null:null,sla:slaState({createdAt:r.createdAt,estimatedDays:r.service.estimatedDays,status:r.status,now,weekend:wk})})) as any);
}

export async function PATCH(req:NextRequest){
 const u=await requireRole(ROLES);if(!u)return no();
 const sc=await requestScope(u);
 const perms=(sc?.perms??[]) as string[];
 if(!sc||!perms.includes('case.review'))return no();

 const parsed=z.object({id:z.string(),status:z.enum(REQUEST_STATUSES),note:z.string().max(500).optional()}).safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return json({error:'به‌روزرسانی انجام نشد.'},400);
 const {id,status,note}=parsed.data;

 if((FINAL_STATUSES as string[]).includes(status)&&!perms.includes('case.approve'))return json({error:'این مرحله فقط با تأیید مدیر ممکن است.'},403);
 const cur=await db.consularRequest.findFirst({where:{id,...sc.where},include:{invoices:{where:{status:{not:'VOID'}},select:{convertedAmount:true}}}});
 if(!cur)return json({error:'پرونده یافت نشد یا خارج از دسترسی شماست.'},404);

 if(cur.status===status)return json({error:'وضعیت جدید با وضعیت فعلی یکسان است.'},409);
 if(blockedByIdentityReview(cur.identityReview,status))return json({error:'هویت متقاضی هنوز تأیید نشده است (مشکوک / در حال بررسی)؛ ابتدا هویت را تأیید کنید.',code:'IDENTITY_REVIEW_PENDING'},409);
 const override=u.role==='SUPER_ADMIN';
 if(!canMoveRequest(cur.status,status,{override}))return json({error:'این تغییر وضعیت در گردش‌کار مجاز نیست.'},409);
 if(paymentRequiredBeforeFinal()&&needsSecondApproval(status)){
  // مبلغ الزامی از فاکتورهای غیرباطل یا تعرفه‌ی معتبر می‌آید (نه Service.fee قدیمی).
  const tariffs=await db.tariff.findMany({where:{serviceId:cur.serviceId}});
  const required=paymentRequiredAmount(cur.invoices.map(i=>i.convertedAmount),pickTariff(tariffs,cur.serviceId,cur.consulateId,new Date())?.priceUsdCents??null);
  if(!finalPaymentOk(required,cur.paymentStatus))
  return json({error:'پرداخت این پرونده تکمیل نشده است.'},409);
 }

 // تأیید دو نفره: درخواست ثبت می‌شود و نفر دوم (غیر از درخواست‌دهنده) باید تأیید کند
 if(twoPersonEnabled()&&needsSecondApproval(status)){
  const existing=await db.requestApproval.findFirst({where:{requestId:cur.id,toStatus:status,status:'PENDING'}});
  const ap=existing??await db.requestApproval.create({data:{requestId:cur.id,toStatus:status,note,requestedById:u.id}});
  await audit(u.id,'REQUEST_APPROVAL_REQUESTED',cur.trackingCode+':'+cur.status+'→'+status);
  return json({ok:true,pending:true,approvalId:ap.id},202);
 }

 const ok=await applyStatus(cur,status,note||'وضعیت پرونده به‌روزرسانی شد.',u.username);
 if(!ok)return json({error:'پرونده هم‌زمان توسط شخص دیگری تغییر کرد؛ صفحه را تازه کنید.'},409);
 await audit(u.id,'REQUEST_STATUS_CHANGED',cur.trackingCode+':'+cur.status+'→'+status,override&&!canMoveRequest(cur.status,status)?'OVERRIDE':undefined);
 return json({ok:true});
}
