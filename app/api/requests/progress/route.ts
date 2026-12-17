import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {getSession} from '@/lib/auth';import {accessibleRequestForDocs} from '@/lib/access';
import {checklist,citizenMissing,categoryVisibleTo} from '@/lib/service-docs-core';
import {buildProgress} from '@/lib/case-progress-core';
export const runtime='nodejs';export const dynamic='force-dynamic';
const err=(m:string,s:number)=>NextResponse.json({error:m},{status:s});
/** مراحل پرونده + مسئول فعلی (بخش/کارمند) + فهرست PDFهای قابل مشاهده. همه از رکوردهای واقعی DB؛ شهروند فقط پروندهٔ خودش. */
export async function GET(req:NextRequest){
 const s=await getSession();if(!s)return err('ابتدا وارد شوید.',401);
 const id=req.nextUrl.searchParams.get('id')||'';if(!id||id.length>64)return err('درخواست نامعتبر است.',400);
 const r=await accessibleRequestForDocs(s,id);if(!r)return err('پرونده یافت نشد یا دسترسی ندارید.',404);
 const full=await db.consularRequest.findUnique({where:{id:r.id},include:{service:{select:{code:true,title:true,departmentId:true}},invoices:{orderBy:{issuedAt:'desc'},take:1,select:{number:true}},
  documents:{select:{id:true,category:true,status:true,version:true,scan:true},orderBy:[{category:'asc'},{version:'desc'}]},archive:{select:{id:true}},issuance:{select:{fileDocumentId:true}},
  assignments:{where:{active:true},orderBy:{createdAt:'desc'},take:1,select:{assigneeId:true}},approvals:{where:{status:'APPROVED'},orderBy:{decidedAt:'desc'},take:1,select:{decidedById:true}},
  events:{orderBy:[{createdAt:'desc'},{id:'desc'}],take:20,select:{status:true,createdAt:true}}}});
 if(!full)return err('پرونده یافت نشد.',404);
 let fd:Record<string,unknown>={};try{fd=JSON.parse(full.formData||'{}')}catch{fd={}}
 const items=checklist(full.service.code,fd,full.documents.map(d=>({id:d.id,category:d.category,status:d.status,version:d.version})));
 const missing=citizenMissing(items);
 const nameOf=async(uid?:string|null)=>uid?(await db.user.findUnique({where:{id:uid},select:{fullName:true}}))?.fullName??null:null;
 const dept=full.service.departmentId?(await db.department.findUnique({where:{id:full.service.departmentId},select:{title:true}}))?.title??null:null;
 const pay=await db.payment.findFirst({where:{requestId:full.id,status:'APPROVED'},orderBy:{createdAt:'desc'},select:{approvedBy:true}});
 const finName=pay?.approvedBy?(await db.user.findUnique({where:{username:pay.approvedBy},select:{fullName:true}}))?.fullName??null:null;
 const receipt=full.documents.find(d=>d.category==='PAYMENT_RECEIPT');
 const prog=buildProgress({status:full.status,paymentStatus:full.paymentStatus,invoiceIssued:full.invoices.length>0,docsMissingForCitizen:missing.length,receiptUploaded:!!receipt,
  departmentTitle:dept,assigneeName:await nameOf(full.assignments[0]?.assigneeId),financeApproverName:finName,managerName:await nameOf(full.approvals[0]?.decidedById),archived:!!full.archive,issued:!!full.issuance});
 // PDFهای قابل مشاهده برای این کاربر (مالی: فرم/فاکتور/رسید؛ شهروند: همه‌ی مدارک خودش). سند صادرشده فقط پس از صدور.
 const pdfs:{key:string;label:string;href:string}[]=(s.role==='FINANCE'?[]:[{key:'form',label:'فرم درخواست و مدارک ضمیمه',href:'/api/requests/form?id='+full.id}]);
 if(full.invoices.length)pdfs.push({key:'invoice',label:'فاکتور '+full.invoices[0].number,href:'/api/requests/form?part=invoice&id='+full.id});
 if(receipt&&receipt.scan!=='INFECTED'&&categoryVisibleTo(s.role,'PAYMENT_RECEIPT'))pdfs.push({key:'receipt',label:'رسید پرداخت',href:'/api/documents/'+receipt.id+'?view=1'});
 if(full.issuance?.fileDocumentId&&full.status!=='REJECTED'&&s.role!=='FINANCE')pdfs.push({key:'issued',label:'سند صادرشده',href:'/api/documents/'+full.issuance.fileDocumentId+'?view=1'});
 return NextResponse.json({trackingCode:full.trackingCode,serviceTitle:full.service.title,status:full.status,paymentStatus:full.paymentStatus,...prog,
  missingDocs:missing.filter(m=>categoryVisibleTo(s.role,m.category)).map(m=>({category:m.category,label:m.label,state:m.state})),canProceedToPayment:missing.length===0,pdfs,
  events:full.events.slice().reverse().map(event=>({status:event.status,createdAt:event.createdAt.toISOString()}))},{headers:{'Cache-Control':'private, no-store'}})}
