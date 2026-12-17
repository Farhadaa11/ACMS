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
  const submittedPaidAt=new Date(parsed.data.paidAt);if(submittedPaidAt.getTime()>Date.now()+5*60_000)return err('تاریخ پرداخت نمی‌تواند در آینده باشد.',400);
  const file=f.get('receipt');
  if(!(file instanceof File))return err('تصویر یا PDF رسید بانکی الزامی است.',400);
  const up=await prepareUpload(file);
  if(!up.ok)return err(up.error,up.status);
  // prepareUpload rejects INFECTED/ERROR scans; successful results are CLEAN or NOT_SCANNED.
  const r=await db.consularRequest.findUnique({where:{trackingCode:parsed.data.trackingCode.toUpperCase()}});
  const access=r?canActOnRequest(r.userId,s,{allowLegacyAnon:legacyAnonPaymentAllowed(process.env)}):'DENIED';
  if(!r||access==='DENIED')return err('پرونده یافت نشد.',404);
  if(r.paymentStatus!=='UNPAID')return err('برای این پرونده یک پرداخت در حال بررسی یا ثبت‌شده وجود دارد.',409,'PAYMENT_ALREADY_STARTED');
  const now=new Date();
  const inv=await db.invoice.findFirst({where:{requestId:r.id,status:'ISSUED'},orderBy:{issuedAt:'desc'}});
  if(!inv)return err('ابتدا فاکتور صادر شود.',409,'INVOICE_REQUIRED');
  if(inv.validUntil<=now)return err('مهلت فاکتور تمام شده است؛ فاکتور جدید صادر کنید.',409,'INVOICE_EXPIRED');
  if(!Number.isSafeInteger(inv.convertedAmount)||inv.convertedAmount<=0)return err('مبلغ فاکتور نامعتبر است.',409,'BAD_AMOUNT');

  const bytes=up.bytes;
  const receiptOcr=await extractPaymentReceiptText(bytes,up.mime);
  const digits=(v:string)=>v.replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06F0)).replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x0660));
  const norm=(v:string)=>digits(v).replace(/[^A-Za-z0-9]/g,'').toUpperCase();
  const normalizeReceiptDate=(v:string)=>{const x=digits(v).trim();let m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(x);if(m)return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;m=/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(x);if(m)return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return null};
  const ocrDate=receiptOcr.data.paymentDate?normalizeReceiptDate(receiptOcr.data.paymentDate):null;
  const receiptDateMatch=ocrDate?ocrDate===submittedPaidAt.toISOString().slice(0,10):null;
  const ocrAmount=receiptOcr.data.amount?Number(digits(receiptOcr.data.amount).replace(/[^0-9]/g,'')):NaN;
  const receiptAmountMatch=Number.isSafeInteger(ocrAmount)?ocrAmount===inv.convertedAmount:null;
  const receiptTraceMatch=receiptOcr.data.traceNumber?norm(receiptOcr.data.traceNumber)===norm(parsed.data.receiptRef):null;
  const name=(file.name||'receipt').replace(/[\\/\0]/g,'_').slice(0,120);
  stored=await saveEncrypted(bytes);
  const doc=await db.document.create({data:{requestId:r.id,category:'OTHER',version:1,originalName:name,storedName:stored,mimeType:up.mime,size:bytes.length,sha256:sha(bytes),scan:up.scan,uploadedById:s.id}});
  try{
   const payment=await db.$transaction(async tx=>{
    const reserved=await tx.consularRequest.updateMany({where:{id:r.id,paymentStatus:'UNPAID'},data:{paymentStatus:'PENDING_APPROVAL'}});
    if(reserved.count!==1)throw new Error('PAYMENT_RACE');
    const invoiceReserved=await tx.invoice.updateMany({where:{id:inv.id,requestId:r.id,status:'ISSUED',validUntil:{gt:now}},data:{status:'PENDING_APPROVAL'}});
    if(invoiceReserved.count!==1)throw new Error('INVOICE_NO_LONGER_PAYABLE');
    const created=await tx.payment.create({data:{requestId:r.id,amount:inv.convertedAmount,reference:ref(),invoiceId:inv.id,currency:inv.convertedCurrency,method:'MANUAL_RECEIPT',bankPaidAt:submittedPaidAt,bankTraceNumber:parsed.data.receiptRef.toUpperCase(),receiptDocumentId:doc.id,gateway:null,receiptOcrStatus:receiptOcr.status,receiptDateMatch,receiptAmountMatch,receiptTraceMatch,receiptOcrData:JSON.stringify(receiptOcr.data)}});
    await tx.consularRequest.update({where:{id:r.id},data:{paymentReference:created.reference}});
    await writeAuditTx(tx,s.id,'BANK_RECEIPT_SUBMITTED',created.reference,JSON.stringify({invoice:inv.number,amount:created.amount,receiptRef:created.bankTraceNumber,bank:parsed.data.bankName,documentId:doc.id}));
    return created;
   });
   return NextResponse.json({ok:true,reference:payment.reference,status:payment.status,invoice:inv.number,amount:payment.amount,currency:payment.currency,receiptOcrStatus:payment.receiptOcrStatus,receiptDateMatch:payment.receiptDateMatch,receiptAmountMatch:payment.receiptAmountMatch,receiptTraceMatch:payment.receiptTraceMatch},{status:201});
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
