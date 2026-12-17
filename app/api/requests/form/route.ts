import {NextRequest,NextResponse} from 'next/server';
import {existsSync} from 'node:fs';import {join} from 'node:path';
import {db} from '@/lib/db';import {getSession,audit} from '@/lib/auth';import {accessibleRequestForDocs} from '@/lib/access';
import {readDecrypted} from '@/lib/docs';import {openField,CTX} from '@/lib/field-crypto';
import {parseFields} from '@/lib/forms';
import {checklist,categoryVisibleTo,DOC_LABEL_FA} from '@/lib/service-docs-core';
import {usdCentsToToman} from '@/lib/money';import {tomanToRial,invoiceAmountRial} from '@/lib/consular-fees-core';
import {renderServiceForm,renderInvoiceSheet,parseLineItems,type Attachment} from '@/lib/service-form-core';
export const runtime='nodejs';export const dynamic='force-dynamic';
const MAX_EMBED=3*1024*1024;const IMG=new Set(['image/png','image/jpeg']);
const err=(m:string,s:number)=>NextResponse.json({error:m},{status:s});
const OWN_FA:Record<string,string>={TAZKIRA:'تذکره',PASSPORT:'پاسپورت',AMAYESH:'کارت آمایش',IRAN_NATIONAL_ID:'کارت ملی ایران'};
async function embed(storedName:string,mime:string):Promise<{dataUri?:string;note?:string}>{
 if(!IMG.has(mime))return{note:'فایل PDF است؛ در سامانه از طریق «مشاهده» باز می‌شود'};
 try{const b=await readDecrypted(storedName);if(b.length>MAX_EMBED)return{note:'حجم فایل برای درج در فرم زیاد است؛ از طریق سامانه ببینید'};return{dataUri:'data:'+mime+';base64,'+b.toString('base64')}}
 catch{return{note:'خواندن فایل ممکن نشد'}}}
/** فرم A4 اختصاصی خدمت + مدارک شهروند و مدارک بارگذاری‌شده زیر آن. شهروند فقط پرونده‌ی خودش؛ کارمند فقط دامنه‌ی خودش؛ مالی فقط فرم/عکس/رسید. */
export async function GET(req:NextRequest){
 const s=await getSession();if(!s)return err('ابتدا وارد شوید.',401);
 const id=req.nextUrl.searchParams.get('id')||'';if(!id||id.length>64)return err('درخواست نامعتبر است.',400);
 const r=await accessibleRequestForDocs(s,id);if(!r)return err('پرونده یافت نشد یا دسترسی ندارید.',404);
 const full=await db.consularRequest.findUnique({where:{id:r.id},include:{service:true,
  invoices:{orderBy:{issuedAt:'desc'},take:1},
  documents:{orderBy:[{category:'asc'},{version:'desc'}]}}});
 if(!full)return err('پرونده یافت نشد.',404);
 const logo0=existsSync(join(process.cwd(),'public/images/emblem-original.png'))?'/images/emblem-original.png':null;
 const HDR={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"};
 // فاکتور PDF/A4 (چاپ ← ذخیره به PDF): فقط مبالغ ثابت‌شدهٔ هنگام صدور؛ مالی هم می‌بیند.
 if(req.nextUrl.searchParams.get('part')==='invoice'){const iv=full.invoices[0];if(!iv)return err('فاکتوری صادر نشده است.',404);
  await audit(s.id,'INVOICE_SHEET_VIEWED',iv.number).catch(()=>{});
  return new NextResponse(renderInvoiceSheet({number:iv.number,trackingCode:full.trackingCode,applicantName:full.applicantName,serviceTitle:full.service.title,issuedAt:iv.issuedAt,validUntil:iv.validUntil,generatedAt:new Date(),logoUrl:logo0,items:parseLineItems(iv.lineItems),total:iv.convertedAmount,currency:iv.convertedCurrency,discount:iv.discountAmount,status:iv.status,paymentStatus:full.paymentStatus,inRial:true,discountToman:iv.convertedCurrency==='IRT'&&iv.discountAmount>0?usdCentsToToman(iv.discountAmount,iv.exchangeRate,iv.roundingUnit):0,discountRial:iv.convertedCurrency==='IRR'&&iv.discountAmount>0?tomanToRial(usdCentsToToman(iv.discountAmount,iv.exchangeRate,iv.roundingUnit)):0,paidRial:full.paymentStatus==='PAID'?invoiceAmountRial(iv.convertedAmount,iv.convertedCurrency):0}),{status:200,headers:HDR})}
 if(s.role==='FINANCE')return err('پرونده یافت نشد.',404); // D-02: FINANCE gets only the invoice sheet above, never the full service form.
 let values:Record<string,string>={};try{values=JSON.parse(full.formData||'{}')}catch{values={}}
 const docs=full.documents.filter(d=>categoryVisibleTo(s.role,d.category));
 const items=checklist(full.service.code,values,docs.map(d=>({id:d.id,category:d.category,status:d.status,version:d.version,reviewNote:d.reviewNote}))).filter(i=>categoryVisibleTo(s.role,i.category));
 const attachments:Attachment[]=[];
 // فقط آخرین نسخهٔ هر مدرک و فقط فایل‌های غیرآلوده.
 const seen=new Set<string>();
 for(const d of docs){if(seen.has(d.category)||d.scan==='INFECTED')continue;seen.add(d.category);
  attachments.push({label:DOC_LABEL_FA[d.category]||d.category,originalName:d.originalName,version:d.version,status:d.status,mime:d.mimeType,...await embed(d.storedName,d.mimeType)})}
 // مدارک هویتی شهروند (تذکره/پاسپورت/...) برای کارمند و مدیر؛ برای مالی هرگز.
 if(s.role!=='FINANCE'&&full.userId){
  const ids=await db.applicantIdentityDocument.findMany({where:{userId:full.userId,scan:{not:'INFECTED'}},orderBy:{uploadedAt:'desc'}});
  const k=new Set<string>();
  for(const d of ids){const key=d.documentType+':'+d.side;if(k.has(key))continue;k.add(key);
   attachments.unshift({label:'مدرک شهروند: '+(OWN_FA[d.documentType]||d.documentType)+(d.side==='BACK'?' (پشت)':d.side==='VISA_PAGE'?' (صفحهٔ ویزا)':''),originalName:d.originalName,version:1,status:d.reviewStatus,mime:d.mimeType,...await embed(d.storedName,d.mimeType)})}}
 const office=full.consulateId?(await db.consulate.findUnique({where:{id:full.consulateId},select:{name:true}}))?.name:null;
 const inv=full.invoices[0];
 let nid:string|null=null;if(s.role!=='FINANCE'&&full.nationalId){try{nid=openField(full.nationalId,CTX.requestId)}catch{nid=null}}
 const logoUrl=existsSync(join(process.cwd(),'public/images/emblem-original.png'))?'/images/emblem-original.png':null;
 const html=renderServiceForm({trackingCode:full.trackingCode,serviceTitle:full.service.title,createdAt:full.createdAt,generatedAt:new Date(),logoUrl,
  applicant:{name:full.applicantName,phone:full.phone,nationalId:nid},fields:parseFields(full.service.formSchema),values,checklist:items,
  invoice:inv?{number:inv.number,amount:invoiceAmountRial(inv.convertedAmount,inv.convertedCurrency),currency:'IRR',status:inv.status}:null,paymentStatus:full.paymentStatus,officeName:office,attachments});
 await audit(s.id,'SERVICE_FORM_VIEWED',full.trackingCode).catch(()=>{});
 return new NextResponse(html,{status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"}})}
