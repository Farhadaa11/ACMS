import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {getGateway} from '@/lib/gateway/adapter';
import {decideCallback,resolvePaymentMode} from '@/lib/payment-core';
import {releaseFailed} from '@/lib/payment';
import {recordSecurityEvent} from '@/lib/security-events';

export const dynamic='force-dynamic';

const flat=(it:Iterable<[string,FormDataEntryValue|string]>)=>{const o:Record<string,string>={};for(const [k,v] of it)if(typeof v==='string'&&k.length<=64)o[k]=v.slice(0,512);return o};
async function readData(req:NextRequest):Promise<Record<string,string>>{
 if(req.method==='GET')return flat(req.nextUrl.searchParams.entries());
 const ct=req.headers.get('content-type')||'';
 if(ct.includes('application/json')){const j=await req.json().catch(()=>null);return j&&typeof j==='object'?flat(Object.entries(j as Record<string,unknown>).map(([k,v])=>[k,String(v)] as [string,string])):{}}
 return flat((await req.formData().catch(()=>new FormData())).entries())}

/**
 * Callback درگاه. هیچ‌چیز از Callback به‌تنهایی پذیرفته نمی‌شود:
 * اصالت (Adapter) ← تطبیق مبلغ با پرداخت ثبت‌شده از فاکتور ← استعلام سمت سرور ← یکتایی شناسه‌ی تراکنش.
 * پرداخت موفق = VERIFIED و ورود به صف مالی (تأیید نهایی با واحد مالی)؛ ناموفق = FAILED و بدون ارجاع به واحد اجرایی.
 */
async function handle(req:NextRequest){
 const ip=clientIp(req);
 if(!(await rateLimitShared('pay-cb:'+ip,60,60_000)).ok)return NextResponse.json({error:'too many'},{status:429});
 if(!['GATEWAY','BOTH'].includes(resolvePaymentMode(process.env)))return NextResponse.json({error:'not available'},{status:404});
 const gw=getGateway();if(!gw)return NextResponse.json({error:'درگاه پیکربندی نشده است.'},{status:503});
 const parsed=gw.parseCallback(await readData(req));
 if(!parsed||!parsed.authentic){
  await recordSecurityEvent('ACCESS_DENIED',{req,ip,path:'/api/pay/callback',detail:'PAYMENT_CALLBACK_FORGED'});
  return NextResponse.json({error:'درخواست نامعتبر است.'},{status:400})}
 const pay=await db.payment.findUnique({where:{reference:parsed.ref}});
 if(!pay||pay.gateway!==gw.name||!pay.gatewayRef){
  await recordSecurityEvent('ACCESS_DENIED',{req,ip,path:'/api/pay/callback',detail:'PAYMENT_CALLBACK_UNKNOWN_REF'});
  return NextResponse.json({error:'تراکنش یافت نشد.'},{status:404})}

 let inquiry:{ok:boolean;amount:number;txId:string}|null=null;
 // استعلام فقط وقتی لازم است که پرداخت هنوز در انتظار است و درگاه ادعای موفقیت دارد.
 if(pay.status==='PENDING'&&parsed.status==='OK'&&parsed.amount===pay.amount){
  try{inquiry=await gw.inquire({gatewayRef:pay.gatewayRef,ref:pay.reference})}catch(e){console.error('[pay-cb] inquiry failed',e instanceof Error?e.message:e)}}
 const dup=parsed.txId?await db.payment.findFirst({where:{gatewayTxId:parsed.txId,id:{not:pay.id}},select:{id:true}}):null;
 const d=decideCallback({authentic:true,payment:{status:pay.status,amount:pay.amount},callback:{amount:parsed.amount,status:parsed.status,txId:parsed.txId},inquiry,txIdUsedByOther:!!dup});

 let status=pay.status;
 if(d.action==='VERIFY'){
  // شرط status=PENDING در خود UPDATE: از دو بار تأیید هم‌زمان جلوگیری می‌کند.
  let up:{count:number}={count:0};
  let uniqueTxConflict=false;
  try{
   up=await db.$transaction(async tx=>{const r=await tx.payment.updateMany({where:{id:pay.id,status:'PENDING'},data:{status:'VERIFIED',gatewayTxId:parsed.txId,verifiedAt:new Date()}});if(r.count===1)await writeAuditTx(tx,undefined,'PAYMENT_VERIFIED',pay.reference,JSON.stringify({tx:parsed.txId,amount:pay.amount}));return r}); // تأیید + ممیزی در یک تراکنش؛ P2002 از همین تراکنش بیرون می‌آید
  }catch(error){
   // بررسی قبلی gatewayTxId کافی نیست: دو Callback می‌توانند هم‌زمان از آن عبور کنند.
   // قید یکتای دیتابیس داور نهایی است؛ برخورد P2002 باید رزرو پرداخت دوم را آزاد کند.
   uniqueTxConflict=!!error&&typeof error==='object'&&(error as {code?:string}).code==='P2002';
   if(!uniqueTxConflict)console.error('[pay-cb] verification update failed',error instanceof Error?error.message:error);
  }
  if(up.count===1){status='VERIFIED'}
  else if(uniqueTxConflict){
   await releaseFailed(pay.id,pay.requestId,pay.invoiceId,'DUPLICATE_TRANSACTION',tx=>writeAuditTx(tx,undefined,'PAYMENT_FAILED',pay.reference,'DUPLICATE_TRANSACTION')).catch(()=>false);
   status=(await db.payment.findUnique({where:{id:pay.id},select:{status:true}}))?.status??status;
   await recordSecurityEvent('ACCESS_DENIED',{req,ip,path:'/api/pay/callback',detail:'PAYMENT_DUPLICATE_TRANSACTION'});
  }else status=(await db.payment.findUnique({where:{id:pay.id},select:{status:true}}))?.status??status;
 }else if(d.action==='FAIL'){
  await releaseFailed(pay.id,pay.requestId,pay.invoiceId,d.code,tx=>writeAuditTx(tx,undefined,'PAYMENT_FAILED',pay.reference,d.code));
  // Callback هم‌زمان ممکن است قبلاً پرداخت را VERIFIED کرده باشد؛ وضعیت واقعی را دوباره بخوان.
  status=(await db.payment.findUnique({where:{id:pay.id},select:{status:true}}))?.status??pay.status;
  if(['AMOUNT_MISMATCH','INQUIRY_AMOUNT_MISMATCH','DUPLICATE_TRANSACTION','TXID_MISMATCH'].includes(d.code))
   await recordSecurityEvent('ACCESS_DENIED',{req,ip,path:'/api/pay/callback',detail:'PAYMENT_'+d.code});
 }
 const ok=status==='VERIFIED'||status==='APPROVED';
 if(req.method==='GET'){const base=process.env.APP_URL||req.nextUrl.origin;return NextResponse.redirect(new URL('/pay?result='+(ok?'ok':'failed'),base),303)}
 return NextResponse.json({ok,status})}
export const GET=handle;export const POST=handle;
