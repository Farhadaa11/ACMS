import {NextRequest,NextResponse} from 'next/server';
import {randomBytes} from 'crypto';
import {z} from 'zod';
import {db} from '@/lib/db';
import {getSession,writeAuditTx} from '@/lib/auth';
import {canActOnRequest,resolvePaymentMode,legacyAnonPaymentAllowed} from '@/lib/payment-core';
import {prepareUpload} from '@/lib/upload-guard';
import {saveEncrypted,sha,removeStored} from '@/lib/docs';
import {clientIp} from '@/lib/ratelimit';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {recordSecurityEvent} from '@/lib/security-events';
import {extractPaymentReceiptText} from '@/lib/identity/ocr';
import {checklist,citizenMissing} from '@/lib/service-docs-core';import {invoiceAmountRial} from '@/lib/consular-fees-core';
import {compareReceiptOcr,normalizeReceiptTrace} from '@/lib/payment-receipt-ocr-core';
import {reconcileReceipt} from '@/lib/identity/document-compare';
import {isPaidBeforeInvoice} from '@/lib/manual-payment-core';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const err=(error:string,status:number,code?:string)=>NextResponse.json({error,...(code?{code}: {})},{status});
const ref=()=>`RCP-${randomBytes(6).toString('hex').toUpperCase()}`;

/** اطلاعات حساب رسمی از env خوانده می‌شود؛ هیچ راز یا کلید خصوصی در پاسخ قرار نمی‌گیرد. */
export async function GET(){
 return NextResponse.json({
  enabled:['MANUAL','BOTH'].includes(resolvePaymentMode(process.env)),
  bankName:process.env.BANK_NAME||'',
  accountName:process.env.BANK_ACCOUNT_NAME||'',
  accountNumber:process.env.BANK_ACCOUNT_NUMBER||'',
  iban:process.env.BANK_IBAN||'',
  instructions:process.env.BANK_PAYMENT_INSTRUCTIONS||'قبل از ثبت رسید، مبلغ دقیق فاکتور را به حساب رسمی اعلام‌شده واریز کنید.'
 });
}

export async function POST(req:NextRequest){
 const s=await getSession();
 if(!s)return err('ابتدا وارد شوید.',401);
 if(!['MANUAL','BOTH'].includes(resolvePaymentMode(process.env)))return err('پرداخت بانکی در حال حاضر فعال نیست.',503,'PAYMENT_DISABLED');
 const rl=await rateLimitShared('manual-pay:'+s.id,8,10*60_000);
 if(!rl.ok){await recordSecurityEvent('RATE_LIMITED',{req,userId:s.id,path:'/api/pay/manual',detail:'manual-payment'});return NextResponse.json({error:'تعداد درخواست‌ها زیاد است.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}})}
 let stored:string|undefined;
 try{
  const f=await req.formData();
  const parsed=z.object({
   trackingCode:z.string().trim().min(6).max(40),
   receiptRef:z.string().trim().regex(/^[A-Za-z0-9\-_/]{4,40}$/),
   paidAt:z.string().datetime({offset:true}),
   bankName:z.string().trim().min(2).max(80),
   note:z.string().trim().max(300).optional()
  }).safeParse({trackingCode:f.get('trackingCode'),receiptRef:f.get('receiptRef'),paidAt:f.get('paidAt'),bankName:f.get('bankName'),note:f.get('note')||undefined});
  if(!parsed.success)return err('اطلاعات رسید نامعتبر است.',400);
  // شمارهٔ پیگیری به شکل canonical (فقط A-Z0-9) ذخیره می‌شود تا با تغییر خط‌تیره/اسلش/حروف کوچک، قید @unique دور زده نشود (رسید تکراری).
  const canonicalTrace=normalizeReceiptTrace(parsed.data.receiptRef);
  if(canonicalTrace.length<4)return err('اطلاعات رسید نامعتبر است.',400);
  const submittedPaidAt=new Date(parsed.data.paidAt);if(Number.isNaN(submittedPaidAt.getTime()))return err('اطلاعات رسید نامعتبر است.',400);if(submittedPaidAt.getTime()>Date.now()+5*60_000)return err('تاریخ پرداخت نمی‌تواند در آینده باشد.',400);
  const file=f.get('receipt');
  if(!(file instanceof File))return err('تصویر یا PDF رسید بانکی الزامی است.',400);
  const up=await prepareUpload(file);
  if(!up.ok)return err(up.error,up.status);
  // prepareUpload rejects INFECTED/ERROR scans; successful results are CLEAN or NOT_SCANNED.
  const r=await db.consularRequest.findUnique({where:{trackingCode:parsed.data.trackingCode.toUpperCase()}});
  const access=r?canActOnRequest(r.userId,s,{allowLegacyAnon:legacyAnonPaymentAllowed(process.env)}):'DENIED';
  if(!r||access==='DENIED')return err('پرونده یافت نشد.',404);
  if(r.paymentStatus!=='UNPAID')return err('برای این پرونده یک پرداخت در حال بررسی یا ثبت‌شده وجود دارد.',409,'PAYMENT_ALREADY_STARTED');
  // قفل مدارک: تا همهٔ مدارک الزامی این خدمت (غیر از رسید) بارگذاری و غیرردشده نباشد، پرداخت/ارسال به بخش پذیرفته نمی‌شود. سمت سرور.
  {const full=await db.consularRequest.findUnique({where:{id:r.id},select:{formData:true,service:{select:{code:true}},documents:{select:{category:true,status:true,version:true}}}});
   let fd:Record<string,unknown>={};try{fd=JSON.parse(full?.formData||'{}')}catch{fd={}}
   const miss=citizenMissing(checklist(full?.service.code||'OTHER',fd,full?.documents||[]));
   if(miss.length)return err('ابتدا مدارک الزامی را کامل کنید: '+miss.map(m=>m.label).join('، '),409,'DOCS_INCOMPLETE')}
  const now=new Date();
  const inv=await db.invoice.findFirst({where:{requestId:r.id,status:'ISSUED'},orderBy:{issuedAt:'desc'}});
  if(!inv)return err('ابتدا فاکتور صادر شود.',409,'INVOICE_REQUIRED');
  if(inv.validUntil<=now)return err('مهلت فاکتور تمام شده است؛ فاکتور جدید صادر کنید.',409,'INVOICE_EXPIRED');
  let amountRial:number;try{amountRial=invoiceAmountRial(inv.convertedAmount,inv.convertedCurrency)}catch{return err('مبلغ فاکتور نامعتبر است.',409,'BAD_AMOUNT')}if(amountRial<=0)return err('مبلغ فاکتور نامعتبر است.',409,'BAD_AMOUNT');

  const firstInvoice=await db.invoice.findFirst({where:{requestId:r.id},orderBy:{issuedAt:'asc'},select:{issuedAt:true}});
  if(firstInvoice&&isPaidBeforeInvoice(submittedPaidAt,firstInvoice.issuedAt))return err('تاریخ پرداخت پیش از صدور فاکتور این پرونده است؛ رسید مربوط به همین فاکتور نیست.',409,'RECEIPT_BEFORE_INVOICE');

   const bytes=up.bytes;
   // پیش‌بررسی رسید تکراری پیش از OCR/ذخیرهٔ فایل؛ تصمیم نهایی همچنان قید @unique دیتابیس است.
   if(await db.payment.findFirst({where:{bankTraceNumber:canonicalTrace},select:{id:true}})){await recordSecurityEvent('DUPLICATE_RECEIPT',{req,userId:s.id,path:'/api/pay/manual',detail:'bank-trace-reuse-precheck'});return err('این شمارهٔ پیگیری بانکی قبلاً ثبت شده است؛ رسید تکراری پذیرفته نمی‌شود.',409,'DUPLICATE_RECEIPT')}
   const receiptOcr=await extractPaymentReceiptText(bytes,up.mime);
  const receiptChecks=compareReceiptOcr({ocrDate:receiptOcr.data.paymentDate,submittedDate:parsed.data.paidAt,ocrAmount:receiptOcr.data.amount,ocrAmountCurrency:receiptOcr.data.amountCurrency,expectedAmountRial:amountRial,ocrTrace:receiptOcr.data.traceNumber,submittedTrace:canonicalTrace,ocrBank:receiptOcr.data.bankName,submittedBank:parsed.data.bankName});
   const {receiptDateMatch,receiptAmountMatch,receiptTraceMatch,receiptBankMatch}=receiptChecks;
   // تطبیق نهایی رسید (OCR هرگز به‌تنهایی VERIFIED نمی‌دهد؛ بهترین نتیجه PENDING_BANK_CONFIRMATION است).
   const reconciliation=reconcileReceipt({ocrStatus:receiptOcr.status,dateMatch:receiptDateMatch,amountMatch:receiptAmountMatch,traceMatch:receiptTraceMatch,bankMatch:receiptBankMatch,duplicateTrace:false});
   const receiptOcrAudit={...receiptOcr.data,...receiptChecks,reconciliation:reconciliation.result,fields:receiptOcr.fields,readability:receiptOcr.readability,engine:receiptOcr.engine,engineVersion:receiptOcr.engineVersion};
  const name=(file.name||'receipt').replace(/[\\/\0]/g,'_').slice(0,120);
  stored=await saveEncrypted(bytes);
  const doc=await db.document.create({data:{requestId:r.id,category:'PAYMENT_RECEIPT',version:(await db.document.count({where:{requestId:r.id,category:'PAYMENT_RECEIPT'}}))+1,originalName:name,storedName:stored,mimeType:up.mime,size:bytes.length,sha256:sha(bytes),scan:up.scan,uploadedById:s.id}});
  try{
   const payment=await db.$transaction(async tx=>{
    const reserved=await tx.consularRequest.updateMany({where:{id:r.id,paymentStatus:'UNPAID'},data:{paymentStatus:'PENDING_APPROVAL'}});
    if(reserved.count!==1)throw new Error('PAYMENT_RACE');
    const invoiceReserved=await tx.invoice.updateMany({where:{id:inv.id,requestId:r.id,status:'ISSUED',validUntil:{gt:now}},data:{status:'PENDING_APPROVAL'}});
    if(invoiceReserved.count!==1)throw new Error('INVOICE_NO_LONGER_PAYABLE');
    const created=await tx.payment.create({data:{requestId:r.id,amount:amountRial,reference:ref(),invoiceId:inv.id,currency:'IRR',method:'MANUAL_RECEIPT',bankPaidAt:submittedPaidAt,bankTraceNumber:canonicalTrace,receiptDocumentId:doc.id,gateway:null,receiptOcrStatus:receiptOcr.status,receiptDateMatch,receiptAmountMatch,receiptTraceMatch,receiptBankMatch,receiptOcrData:JSON.stringify(receiptOcrAudit)}});
    await tx.consularRequest.update({where:{id:r.id},data:{paymentReference:created.reference}});
    await writeAuditTx(tx,s.id,'BANK_RECEIPT_SUBMITTED',created.reference,JSON.stringify({invoice:inv.number,amount:created.amount,receiptRef:created.bankTraceNumber,bank:parsed.data.bankName,documentId:doc.id}));
    return created;
   });
    return NextResponse.json({ok:true,reference:payment.reference,status:payment.status,invoice:inv.number,amount:payment.amount,amountRial:payment.amount,currency:payment.currency,receiptOcrStatus:payment.receiptOcrStatus,receiptDateMatch:payment.receiptDateMatch,receiptAmountMatch:payment.receiptAmountMatch,receiptTraceMatch:payment.receiptTraceMatch,receiptBankMatch:payment.receiptBankMatch,reconciliation:reconciliation.result,messageFa:reconciliation.messageFa},{status:201});
  }catch(e){await db.document.delete({where:{id:doc.id}}).catch(()=>{});throw e}
 }catch(e:any){
  if(stored)await removeStored(stored).catch(()=>{});
  if(e?.code==='P2002'&&String(JSON.stringify(e?.meta?.target||'')).includes('bankTraceNumber')){await recordSecurityEvent('DUPLICATE_RECEIPT',{req,userId:s.id,path:'/api/pay/manual',detail:'bank-trace-reuse'}).catch(()=>{});return err('این شمارهٔ پیگیری بانکی قبلاً ثبت شده است؛ رسید تکراری پذیرفته نمی‌شود.',409,'DUPLICATE_RECEIPT')}
  if(e?.message==='PAYMENT_RACE')return err('این پرداخت هم‌زمان توسط شخص دیگری ثبت شد.',409);
  if(e?.message==='INVOICE_NO_LONGER_PAYABLE')return err('فاکتور دیگر معتبر یا قابل پرداخت نیست؛ فاکتور جدید صادر کنید.',409,'INVOICE_NO_LONGER_PAYABLE');
  console.error('[manual-pay] failed',e instanceof Error?e.message:e);
  return err('ثبت رسید بانکی انجام نشد.',400);
 }
}
