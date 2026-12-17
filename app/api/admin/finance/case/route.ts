import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {audit} from '@/lib/auth';
import {actor,forbidden} from '@/lib/guard';
import {requestScope} from '@/lib/access';
import {parseFields} from '@/lib/forms';
import {openField,CTX} from '@/lib/field-crypto';
import {DOC_LABEL_FA,FINANCE_VISIBLE_CATEGORIES} from '@/lib/service-docs-core';
import {rateLimitShared} from '@/lib/ratelimit-shared';
export const runtime='nodejs';export const dynamic='force-dynamic';

const err=(m:string,s:number)=>NextResponse.json({error:m},{status:s});
const mask=(v:string)=>v.length<=4?'****':'*'.repeat(v.length-4)+v.slice(-4);
/** نقش‌هایی که پروندهٔ کامل مالی را می‌بینند؛ دامنه همچنان با requestScope (شعبه) محدود می‌شود. */
const ROLES=['FINANCE','SUPER_ADMIN','CONSULAR_ADMIN'];

/**
 * پروندهٔ کامل برای امور مالی: خلاصهٔ درخواست، محتوای فرم، فاکتور(ها)، پرداخت‌ها (با نتیجهٔ تطبیق OCR)،
 * فهرست همهٔ مدارک و عکس‌ها (از جمله عکس زندهٔ تأیید هویت) و خط زمانی.
 * فایل‌ها از مسیر /api/documents/[id] باز می‌شوند که خودش دسترسی را می‌سنجد و DOC_VIEWED را در audit ثبت می‌کند؛
 * دیدن خودِ این پرونده هم یک‌بار در audit ثبت می‌شود (FINANCE_CASE_VIEWED).
 */
export async function GET(req:NextRequest){
 const a=await actor();if(!a||!ROLES.includes(a.role)||!a.permissions.includes('finance.view'))return forbidden();
 const rl=await rateLimitShared('finance-case:'+a.id,120,10*60_000);if(!rl.ok)return err('تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.',429);
 const id=(req.nextUrl.searchParams.get('id')||'').trim();const code=(req.nextUrl.searchParams.get('code')||'').trim().toUpperCase();
 if((!id||id.length>64)&&(code.length<6||code.length>40))return err('شناسهٔ پرونده نامعتبر است.',400);
 const sc=await requestScope({id:a.id} as any);if(!sc)return err('پرونده یافت نشد.',404);
 const r=await db.consularRequest.findFirst({where:{...(id?{id}:{trackingCode:code}),...sc.where},include:{
  service:{select:{title:true,code:true,fee:true,formSchema:true}},
  invoices:{orderBy:{issuedAt:'desc'}},
  payments:{orderBy:{createdAt:'desc'}},
  documents:{orderBy:[{category:'asc'},{version:'desc'}],select:{id:true,category:true,version:true,status:true,originalName:true,mimeType:true,size:true,scan:true,reviewNote:true,createdAt:true}},
  events:{orderBy:{createdAt:'asc'},select:{status:true,message:true,actor:true,createdAt:true}}}});
 if(!r)return err('پرونده یافت نشد.',404);

 let fd:Record<string,unknown>={};try{fd=JSON.parse(r.formData||'{}')}catch{fd={}}
 const schema=(()=>{try{return parseFields(r.service.formSchema)}catch{return[]}})();
 const label=new Map(schema.map((f:any)=>[f.key,f.label]));
 const form=Object.entries(fd).filter(([,v])=>typeof v==='string'||typeof v==='number').map(([k,v])=>({key:k,label:label.get(k)||k,value:String(v)}));
 let nid='';try{nid=r.nationalId?openField(r.nationalId,CTX.requestId):''}catch{nid=''}

 const payments=r.payments.map(({receiptOcrData,...p})=>{let ocr:Record<string,unknown>={};
  try{const raw=JSON.parse(receiptOcrData||'{}');for(const k of ['paymentDate','amount','traceNumber','bankName','amountCurrency'])if(typeof raw?.[k]==='string')ocr[k]=String(raw[k]).slice(0,180)}catch{}
  return{...p,ocr}});
 const documents=r.documents.filter(d=>FINANCE_VISIBLE_CATEGORIES.includes(d.category)).map(d=>({...d,categoryLabel:DOC_LABEL_FA[d.category]||d.category,
  isImage:/^image\//.test(d.mimeType),viewUrl:`/api/documents/${d.id}?view=1`}));
 const faceCapture=documents.find(d=>d.category==='FACE_CAPTURE')||null;

 await audit(a.id,'FINANCE_CASE_VIEWED',r.trackingCode).catch(()=>undefined);
 // D-02 role split: FINANCE receives only whitelisted financial fields (no form values, phone, national ID, identity review, notes, face capture, or event messages).
 if(a.role==='FINANCE'){
  const finInvoices=r.invoices.map((i:any)=>({id:i.id,number:i.number,status:i.status,convertedAmount:i.convertedAmount,convertedCurrency:i.convertedCurrency,discountAmount:i.discountAmount,discountReason:i.discountReason,voidReason:i.voidReason,issuedAt:i.issuedAt,validUntil:i.validUntil}));
  const finPayments=payments.map((p:any)=>({id:p.id,reference:p.reference,amount:p.amount,currency:p.currency,status:p.status,rejectReason:p.rejectReason,receiptDateMatch:p.receiptDateMatch,receiptAmountMatch:p.receiptAmountMatch,receiptTraceMatch:p.receiptTraceMatch,receiptBankMatch:p.receiptBankMatch,createdAt:p.createdAt,ocr:p.ocr}));
  return NextResponse.json({financeView:true,
   request:{id:r.id,trackingCode:r.trackingCode,applicantName:r.applicantName,status:r.status,paymentStatus:r.paymentStatus,createdAt:r.createdAt,service:{title:r.service.title,code:r.service.code,fee:r.service.fee}},
   form:[],invoices:finInvoices,payments:finPayments,documents,faceCapture:null,events:r.events.map(e=>({status:e.status,createdAt:e.createdAt}))});
 }
 return NextResponse.json({
  request:{id:r.id,trackingCode:r.trackingCode,applicantName:r.applicantName,phone:r.phone,nationalIdMasked:nid?mask(nid):null,status:r.status,paymentStatus:r.paymentStatus,
   identityReview:r.identityReview,assignedOffice:r.assignedOffice,notes:r.notes,createdAt:r.createdAt,service:{title:r.service.title,code:r.service.code,fee:r.service.fee}},
  form,invoices:r.invoices,payments,documents,faceCapture,events:r.events});
}
