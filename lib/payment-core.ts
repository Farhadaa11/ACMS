// منطق خالص پرداخت (بدون وابستگی به دیتابیس/شبکه)؛ کاملاً قابل آزمون.
// اصول: مبلغ فقط از فاکتور؛ تأیید موفقیت فقط با استعلام سمت سرور؛ تکرار بی‌اثر؛ Demo هرگز در Production.
import {createHmac,timingSafeEqual} from 'node:crypto';

// ---------- حالت پرداخت ----------
export type PaymentMode='OFF'|'MANUAL'|'GATEWAY'|'BOTH'|'DEMO';
export type PaymentEnv={PAYMENT_MODE?:string;DEMO_MODE?:string;NODE_ENV?:string};
/** OFF = پرداخت بسته. DEMO فقط خارج از production مجاز است. بدون PAYMENT_MODE، رفتار قدیمی (DEMO_MODE) حفظ می‌شود. */
export function resolvePaymentMode(env:PaymentEnv):PaymentMode{
 const prod=env.NODE_ENV==='production';
 const raw=(env.PAYMENT_MODE||'').trim().toUpperCase();
 const m:PaymentMode|null=raw==='MANUAL'||raw==='GATEWAY'||raw==='BOTH'||raw==='DEMO'||raw==='OFF'?raw:null;
 const mode:PaymentMode=m??(env.DEMO_MODE==='true'?'DEMO':'OFF');
 return mode==='DEMO'&&prod?'OFF':mode}

// ---------- وضعیت پرداخت ----------
export const PAYMENT_STATUSES=['PENDING','VERIFIED','APPROVED','REJECTED','FAILED'] as const;
export type PaymentStatus=typeof PAYMENT_STATUSES[number];
// PENDING: ثبت‌شده؛ VERIFIED: درگاه سمت سرور تأیید کرد و در صف مالی است؛ APPROVED/REJECTED: تصمیم واحد مالی؛ FAILED: ناموفق.
const PAY_NEXT:Record<PaymentStatus,readonly PaymentStatus[]>={
 PENDING:['VERIFIED','APPROVED','REJECTED','FAILED'],VERIFIED:['APPROVED','REJECTED'],APPROVED:[],REJECTED:[],FAILED:[]};
export const isPaymentStatus=(s:string):s is PaymentStatus=>(PAYMENT_STATUSES as readonly string[]).includes(s);
export const canMovePayment=(from:string,to:string):boolean=>isPaymentStatus(from)&&isPaymentStatus(to)&&PAY_NEXT[from].includes(to);
/** پرداخت‌هایی که منتظر تصمیم واحد مالی‌اند. */
export const FINANCE_QUEUE_STATUSES:readonly PaymentStatus[]=['PENDING','VERIFIED'];

// ---------- مجوز دسترسی به پرونده برای پرداخت/فاکتور ----------
export type Viewer={id:string;role:string}|null;
/**
 * - پرونده‌ی دارای مالک: فقط همان شهروند (یا کارمند در دامنه‌ی خودش، که در لایه‌ی دیگر بررسی می‌شود).
 * - پرونده‌ی بدون مالک (ثبت ناشناس قدیمی): به‌صورت پیش‌فرض بسته است (Stage 37).
 *   فقط با فعال‌سازی صریح مدیر (ACMS_ALLOW_LEGACY_ANON_PAYMENT=true) و با کد رهگیری مجاز می‌شود.
 */
export function canActOnRequest(ownerId:string|null|undefined,viewer:Viewer,opts:{allowLegacyAnon?:boolean}={}):'OWNER'|'ANON_LEGACY'|'DENIED'{
 if(!ownerId)return opts.allowLegacyAnon===true?'ANON_LEGACY':'DENIED';
 return viewer&&viewer.role==='CITIZEN'&&viewer.id===ownerId?'OWNER':'DENIED'}
/** پرچم محیطی برای پرونده‌های قدیمی بدون مالک؛ مقدار پیش‌فرض: غیرفعال. */
export const legacyAnonPaymentAllowed=(env:Record<string,string|undefined>):boolean=>env.ACMS_ALLOW_LEGACY_ANON_PAYMENT==='true';

// ---------- استفاده‌ی مجدد از فاکتور معتبر (جلوگیری از باطل‌سازی پیاپی) ----------
export type InvoiceLite={status:string;validUntil:Date};
/** اگر فاکتور ISSUED و هنوز معتبر باشد و تخفیف تازه‌ای خواسته نشده، همان فاکتور برگردانده می‌شود؛ پس از انقضا، فاکتور جدید با نرخ روز صادر می‌شود. */
export const shouldReuseInvoice=(latest:InvoiceLite|null|undefined,now:Date,wantsDiscount:boolean):boolean=>
 !!latest&&latest.status==='ISSUED'&&latest.validUntil>now&&!wantsDiscount;

// ---------- امضای Callback (HMAC-SHA256) ----------
export type CallbackFields={ref:string;amount:number;status:string;txId:string};
const canon=(f:CallbackFields)=>[f.ref,String(f.amount),f.status,f.txId].join('|');
export const signCallback=(secret:string,f:CallbackFields):string=>createHmac('sha256',secret).update(canon(f)).digest('hex');
export function verifyCallbackSignature(secret:string,f:CallbackFields,sig:string):boolean{
 if(!secret||secret.length<16||!/^[0-9a-f]{64}$/i.test(sig||''))return false;
 const a=Buffer.from(signCallback(secret,f),'hex'),b=Buffer.from(sig,'hex');
 return a.length===b.length&&timingSafeEqual(a,b)}

// ---------- تصمیم Callback ----------
export type CallbackInput={
 authentic:boolean;                                   // اصالت Callback (امضا/کلید) توسط Adapter
 payment:{status:string;amount:number};               // پرداخت ثبت‌شده‌ی خودمان (مبلغ از فاکتور)
 callback:{amount:number;status:string;txId:string};
 inquiry:{ok:boolean;amount:number;txId:string}|null; // نتیجه‌ی استعلام سمت سرور از درگاه
 txIdUsedByOther:boolean;                             // همین شناسه‌ی تراکنش درگاه روی پرداخت دیگری ثبت شده؟
};
export type CallbackDecision={action:'VERIFY'|'FAIL'|'IGNORE'|'REJECT';code:string};
export function decideCallback(i:CallbackInput):CallbackDecision{
 if(!i.authentic)return{action:'REJECT',code:'FORGED_CALLBACK'};
 if(i.payment.status!=='PENDING')return{action:'IGNORE',code:'ALREADY_PROCESSED'}; // پرداخت تکراری → تأییدیه‌ی دوم صادر نمی‌شود
 if(i.callback.amount!==i.payment.amount)return{action:'FAIL',code:'AMOUNT_MISMATCH'};
 if(i.callback.status!=='OK')return{action:'FAIL',code:'GATEWAY_FAILED'};
 if(i.txIdUsedByOther)return{action:'FAIL',code:'DUPLICATE_TRANSACTION'};
 if(!i.inquiry||!i.inquiry.ok)return{action:'FAIL',code:'VERIFY_FAILED'};
 if(i.inquiry.amount!==i.payment.amount)return{action:'FAIL',code:'INQUIRY_AMOUNT_MISMATCH'};
 if(i.inquiry.txId!==i.callback.txId)return{action:'FAIL',code:'TXID_MISMATCH'};
 return{action:'VERIFY',code:'OK'}}

/** پرداخت نهایی برای خدمات پولی: مبلغ الزامی (از فاکتور/تعرفه) بزرگ‌تر از صفر باید PAID باشد. */
export const paymentRequiredAmount=(invoiceAmounts:number[],tariffUsdCents:number|null):number=>
 Math.max(0,...invoiceAmounts,tariffUsdCents??0);
