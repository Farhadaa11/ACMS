import {NextRequest,NextResponse} from 'next/server';
import {randomBytes} from 'crypto';
import {z} from 'zod';
import {db} from '@/lib/db';
import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {getSession,writeAuditTx} from '@/lib/auth';
import {resolvePaymentMode,canActOnRequest,legacyAnonPaymentAllowed} from '@/lib/payment-core';
import {getGateway} from '@/lib/gateway/adapter';
import {recordSecurityEvent} from '@/lib/security-events';
import {releaseFailed} from '@/lib/payment';import {bankInfo} from '@/lib/bank-info-core';import {invoiceAmountRial} from '@/lib/consular-fees-core';

export const dynamic='force-dynamic';
const json=(body:object,status=200)=>NextResponse.json(body,{status});
class PayError extends Error{constructor(public code:string,msg:string,public status=409){super(msg)}}
const newRef=(p:string)=>p+'-'+randomBytes(6).toString('hex').toUpperCase();
/** حالت فعال پرداخت برای رابط کاربری. در MANUAL شمارهٔ کارت/شبای سفارت (اطلاعات عمومی حساب، از env) هم برمی‌گردد؛ هیچ رازی نیست. */
export async function GET(){const mode=resolvePaymentMode(process.env);return json({mode,bank:mode==='MANUAL'||mode==='BOTH'?bankInfo(process.env):null,gatewayAvailable:!!getGateway()})}
const body=z.object({trackingCode:z.string().min(6).max(40),receiptRef:z.string().trim().regex(/^[A-Za-z0-9\-_/]{4,40}$/).optional(),paymentMethod:z.enum(['GATEWAY','DEMO']).optional()});

/**
 * شروع پرداخت. مبلغ همیشه از فاکتور معتبر سرور خوانده می‌شود (ورودی مرورگر هیچ نقشی ندارد).
 * حالت‌ها (PAYMENT_MODE): OFF بسته | MANUAL رسید بانکی با تأیید مالی | GATEWAY درگاه + Callback + استعلام | DEMO فقط خارج از production.
 * مسیر قدیمی بدون فاکتور (Service.fee) حذف شده است.
 */
export async function POST(req:NextRequest){
 const rl=await rateLimitShared('pay:'+clientIp(req),10,60_000);
 if(!rl.ok)return json({error:'تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.'},429);
 const configuredMode=resolvePaymentMode(process.env);
 if(configuredMode==='OFF')return json({error:'پرداخت آنلاین در حال حاضر فعال نیست.',code:'PAYMENT_DISABLED'},503);
 const p=body.safeParse(await req.json().catch(()=>null));
 if(!p.success)return json({error:'اطلاعات نامعتبر است.'},400);
 const mode=configuredMode==='BOTH'?(p.data.paymentMethod==='GATEWAY'?'GATEWAY':p.data.paymentMethod==='DEMO'?'DEMO':'OFF'):configuredMode;
 if(mode==='OFF')return json({error:'روش پرداخت آنلاین انتخاب نشده یا درگاه فعال نیست.'},400);
 try{
  const r=await db.consularRequest.findUnique({where:{trackingCode:p.data.trackingCode.toUpperCase()}});
  const ses=await getSession();
  const access=r?canActOnRequest(r.userId,ses,{allowLegacyAnon:legacyAnonPaymentAllowed(process.env)}):'DENIED';
  if(!r||access==='DENIED'){
   if(r)await recordSecurityEvent('ACCESS_DENIED',{req,ip:clientIp(req),userId:ses?.id,path:'/api/pay',detail:'PAY_NOT_OWNER'});
   return json({error:'پرونده یافت نشد.'},404)} // وجود/نبود پرونده‌ی دیگران افشا نمی‌شود
  if(r.paymentStatus!=='UNPAID')return json({error:'برای این پرونده پرداخت ثبت شده است.'},409);

  const now=new Date();
  const inv=await db.invoice.findFirst({where:{requestId:r.id,status:'ISSUED'},orderBy:{issuedAt:'desc'}});
  if(!inv)return json({error:'ابتدا فاکتور صادر شود.',code:'INVOICE_REQUIRED'},409);
  if(inv.validUntil<=now)return json({error:'مهلت فاکتور تمام شده است؛ فاکتور جدید با نرخ روز صادر کنید.',code:'INVOICE_EXPIRED'},409);
  const amount=invoiceAmountRial(inv.convertedAmount,inv.convertedCurrency);
  const currency='IRR' as const;
  if(!Number.isSafeInteger(amount)||amount<=0)return json({error:'مبلغ فاکتور نامعتبر است.',code:'BAD_AMOUNT'},409);

  const gateway=mode==='GATEWAY'?getGateway():null;
  if(mode==='GATEWAY'&&!gateway)return json({error:'درگاه پرداخت پیکربندی نشده است.',code:'GATEWAY_NOT_CONFIGURED'},503);
  if(mode==='MANUAL'&&!p.data.receiptRef)return json({error:'شماره‌ی رسید بانکی را وارد کنید.',code:'RECEIPT_REQUIRED'},400);

  const reference=mode==='MANUAL'?'RCP-'+p.data.receiptRef!.toUpperCase():newRef(mode==='DEMO'?'DEMO':'PAY');
  // رزرو اتمی + ثبت پرداخت در یک تراکنش: فقط یکی از چند درخواست هم‌زمان موفق می‌شود.
  const pay=await db.$transaction(async tx=>{
   const reserved=await tx.consularRequest.updateMany({where:{id:r.id,paymentStatus:'UNPAID'},data:{paymentStatus:'PENDING_APPROVAL'}});
   if(reserved.count!==1)throw new PayError('ALREADY_PAID','برای این پرونده پرداخت ثبت شده است.');
   const invoiceReserved=await tx.invoice.updateMany({where:{id:inv.id,requestId:r.id,status:'ISSUED',validUntil:{gt:now}},data:{status:'PENDING_APPROVAL'}});
   if(invoiceReserved.count!==1)throw new PayError('INVOICE_NO_LONGER_PAYABLE','فاکتور دیگر معتبر یا قابل پرداخت نیست.');
   const created=await tx.payment.create({data:{requestId:r.id,amount,reference,invoiceId:inv.id,currency,
    method:mode==='MANUAL'?'MANUAL_RECEIPT':mode==='GATEWAY'?'GATEWAY':'DEMO',gateway:gateway?.name??null}});
   await tx.consularRequest.update({where:{id:r.id},data:{paymentReference:reference}});
   await writeAuditTx(tx,ses?.id,'PAYMENT_STARTED',reference,JSON.stringify({mode,invoice:inv.number,amount}));
   return created}).catch(e=>{
    if(e instanceof PayError)throw e;
    if((e as {code?:string})?.code==='P2002')throw new PayError('DUPLICATE_REFERENCE','این شماره‌ی رسید/تراکنش قبلاً ثبت شده است.');
    throw e});

  if(mode==='GATEWAY'&&gateway){
   try{
    const base=(process.env.APP_URL||'').replace(/\/$/,'');
    if(!/^https:\/\//.test(base)&&process.env.NODE_ENV==='production')throw new Error('APP_URL must be https in production');
    const st=await gateway.start({ref:pay.reference,amount,currency,callbackUrl:base+'/api/pay/callback'});
    await db.payment.update({where:{id:pay.id},data:{gatewayRef:st.gatewayRef}});
    return json({reference:pay.reference,amount,status:pay.status,currency,invoice:inv.number,redirectUrl:st.redirectUrl})
   }catch(e){
    console.error('[pay] gateway start failed',e instanceof Error?e.message:e);
    await releaseFailed(pay.id,r.id,inv.id,'START_FAILED');
    return json({error:'اتصال به درگاه انجام نشد.',code:'GATEWAY_START_FAILED'},502)}}

  return json({reference:pay.reference,amount,status:pay.status,currency,invoice:inv.number,mode})
 }catch(e){
  if(e instanceof PayError)return json({error:e.message,code:e.code},e.status);
  console.error('[pay] failed',e instanceof Error?e.message:e);
  return json({error:'پرداخت انجام نشد.'},400)}}
