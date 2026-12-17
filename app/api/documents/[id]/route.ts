import {categoryVisibleTo} from '@/lib/service-docs-core';import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';import {db} from '@/lib/db';import {getSession,audit,writeAuditTx} from '@/lib/auth';import {accessibleRequestForDocs,hasPerm} from '@/lib/access';import {readDecrypted} from '@/lib/docs';import {enqueueEvent} from '@/lib/notifications/service';import {canReviewDocument,normalizeReviewNote,reviewNoteRequired} from '@/lib/document-review-core';import {canApproveScannedFile} from '@/lib/upload-policy-core';
export const runtime='nodejs';const err=(m:string,s:number)=>NextResponse.json({error:m},{status:s});
async function load(id:string){const s=await getSession();if(!s)return{e:err('ابتدا وارد شوید.',401)};const d=await db.document.findUnique({where:{id}});if(!d)return{e:err('یافت نشد.',404)};const r=await accessibleRequestForDocs(s,d.requestId);if(!r||!categoryVisibleTo(s.role,d.category))return{e:err('یافت نشد.',404)};return{s,d,r}}
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;const x=await load(id);if(x.e)return x.e;const {s,d,r}=x as any;
 const enhanced=req.nextUrl.searchParams.get('variant')==='enhanced'&&!!d.enhancedStoredName;
 try{const buf=await readDecrypted(enhanced?d.enhancedStoredName:d.storedName);const view=req.nextUrl.searchParams.get('view')==='1';await audit(s.id,view?'DOC_VIEWED':'DOC_DOWNLOADED',r.trackingCode+':'+d.id+(enhanced?':enhanced':''));
  return new NextResponse(buf,{headers:{'content-type':enhanced?'image/png':d.mimeType,'content-length':String(buf.length),'content-disposition':((view||enhanced)?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(enhanced?'enhanced.png':d.originalName),'x-content-type-options':'nosniff','cache-control':'private, no-store','content-security-policy':"sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'"}})}
 catch{return err('خواندن فایل ممکن نشد.',500)}}
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;const x=await load(id);if(x.e)return x.e;const {s,d,r}=x as any;if(s.role==='CITIZEN')return err('دسترسی مجاز نیست.',403);
 // رسید پرداخت فقط توسط امور مالی (finance.approve) و بقیهٔ مدارک توسط کارمند/مدیر بخش (case.review) بررسی می‌شود؛ سمت سرور.
 if(!(await hasPerm(s,d.category==='PAYMENT_RECEIPT'?'finance.approve':'case.review')))return err('دسترسی مجاز نیست.',403);
 try{
  const b=z.object({status:z.enum(['APPROVED','REJECTED','NEEDS_CORRECTION']),note:z.string().max(500).optional()}).parse(await req.json());
  const note=normalizeReviewNote(b.note);
  if(reviewNoteRequired(b.status)&&note.length<5)return err('برای رد یا درخواست اصلاح، توضیح حداقل ۵ حرفی الزامی است.',400);
  if(b.status==='APPROVED'&&!canApproveScannedFile(d.scan,process.env.NODE_ENV,process.env.REQUIRE_AV))return err('برای تأیید مدرک، نتیجهٔ CLEAN آنتی‌ویروس الزامی است.',409);
  if(!canReviewDocument(d.status,b.status))return err('وضعیت فعلی مدرک اجازه این تغییر را نمی‌دهد.',409);
  const changed=await db.$transaction(async(tx)=>{
   const result=await tx.document.updateMany({where:{id:d.id,status:d.status},data:{status:b.status,reviewNote:note||null}});
   if(result.count===1)await writeAuditTx(tx,s.id,'DOC_'+b.status,r.trackingCode+':'+d.id+(note?':'+note:''));
   return result;
  });
  if(changed.count!==1)return err('مدرک هم‌زمان توسط کاربر دیگری تغییر کرده است. صفحه را تازه‌سازی کنید.',409);
  await enqueueEvent(b.status==='APPROVED'?'DOCUMENT_APPROVED':b.status==='REJECTED'?'DOCUMENT_REJECTED':'NEEDS_CORRECTION',{id:r.id,trackingCode:r.trackingCode,userId:r.userId},b.status,d.id+':'+b.status+':'+Math.floor(Date.now()/60000)).catch(()=>{});
  if(r.userId)await db.message.create({data:{userId:r.userId,requestId:r.id,body:`سند «${d.originalName}» ${b.status==='APPROVED'?'تأیید شد':b.status==='REJECTED'?'رد شد':'نیازمند اصلاح است'}${note?': '+note:'.'}`}});
  return NextResponse.json({ok:true,status:b.status});
 }catch{return err('اطلاعات نامعتبر است.',400)}}
