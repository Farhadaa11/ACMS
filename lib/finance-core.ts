// منطق خالص واحد مالی: تصمیم تأیید/رد و گزارش مغایرت. بدون دیتابیس؛ قابل آزمون.
import {canMovePayment,FINANCE_QUEUE_STATUSES} from './payment-core';
export type FinanceAction='APPROVE'|'REJECT';
export type FinanceDecision={ok:true;to:'APPROVED'|'REJECTED';overridden?:boolean}|{ok:false;code:string;message:string};
export const MIN_REJECT_REASON=3;
/** حداقل طول دلیل برای تأیید با وجود مغایرت کنترل خودکار فیش. */
export const MIN_OVERRIDE_REASON=5;
export type ReceiptFlags={receiptDateMatch?:boolean|null;receiptAmountMatch?:boolean|null;receiptTraceMatch?:boolean|null;receiptBankMatch?:boolean|null};
/** مغایرت قطعی = مقدار false (null/undefined یعنی OCR نتیجه‌ای نداده و بررسی دستی لازم است، نه مغایرت). */
export const receiptMismatches=(f:ReceiptFlags)=>([['date',f.receiptDateMatch],['amount',f.receiptAmountMatch],['trace',f.receiptTraceMatch],['bank',f.receiptBankMatch]] as const).filter(([,v])=>v===false).map(([k])=>k);
/** مبلغ فاکتور را در واحد پرداخت مقایسه می‌کند؛ رکوردهای قدیمی بدون currency همان واحد قبلی را حفظ می‌کنند. */
export function expectedPaymentAmount(inv:{convertedAmount:number;convertedCurrency?:string},paymentCurrency?:string):number {
 if(!paymentCurrency)return inv.convertedAmount;
 const invoiceCurrency=inv.convertedCurrency||'IRT';
 if(paymentCurrency==='IRR')return invoiceCurrency==='IRR'?inv.convertedAmount:invoiceCurrency==='IRT'?inv.convertedAmount*10:NaN;
 if(paymentCurrency==='IRT')return invoiceCurrency==='IRR'?inv.convertedAmount/10:invoiceCurrency==='IRT'?inv.convertedAmount:NaN;
 return NaN;
}
/** تأیید فقط با مبلغ برابر فاکتور معتبر؛ رد فقط با دلیل. هیچ تصمیمی روی پرداخت پایانی ممکن نیست. */
export function decideFinance(p:{status:string;amount:number;currency?:string}&ReceiptFlags,inv:{status:string;convertedAmount:number;convertedCurrency?:string}|null,action:FinanceAction,reason?:string,overrideReason?:string):FinanceDecision{
 if(!(FINANCE_QUEUE_STATUSES as readonly string[]).includes(p.status))return{ok:false,code:'NOT_IN_QUEUE',message:'این پرداخت در صف بررسی مالی نیست.'};
 const to=action==='APPROVE'?'APPROVED':'REJECTED';
 if(!canMovePayment(p.status,to))return{ok:false,code:'BAD_TRANSITION',message:'تغییر وضعیت پرداخت مجاز نیست.'};
 if(action==='REJECT'){
  if(!reason||reason.trim().length<MIN_REJECT_REASON)return{ok:false,code:'REASON_REQUIRED',message:'برای رد پرداخت، ثبت دلیل الزامی است.'};
  return{ok:true,to}}
 if(!inv)return{ok:false,code:'NO_INVOICE',message:'فاکتور این پرداخت یافت نشد.'};
 if(inv.status==='VOID')return{ok:false,code:'INVOICE_VOID',message:'فاکتور این پرداخت باطل شده است.'};
 if(inv.status==='PAID')return{ok:false,code:'INVOICE_ALREADY_PAID',message:'این فاکتور قبلاً پرداخت شده است؛ تأیید پرداخت تکراری ممکن نیست.'};
 const expected=expectedPaymentAmount(inv,p.currency);
 if(!Number.isSafeInteger(expected)||expected!==p.amount)return{ok:false,code:'AMOUNT_MISMATCH',message:'مبلغ پرداخت با فاکتور مطابقت ندارد؛ تأیید ممکن نیست.'};
 // مغایرت قطعی فیش (تاریخ/مبلغ/شماره پیگیری/نام بانک) فقط با دلیل صریح کارمند مالی قابل عبور است و در Audit ثبت می‌شود.
 if(receiptMismatches(p).length){if(!overrideReason||overrideReason.trim().length<MIN_OVERRIDE_REASON)return{ok:false,code:'RECEIPT_MISMATCH',message:'کنترل خودکار فیش مغایرت نشان داده است؛ برای تأیید، دلیل بررسی دستی را ثبت کنید یا پرداخت را رد کنید.'};return{ok:true,to,overridden:true}}
 return{ok:true,to}}

// ---------- گزارش مغایرت ----------
export type PayRow={id:string;reference:string;requestId:string;status:string;amount:number;currency?:string;invoiceId:string|null;createdAt:Date};
export type InvRow={id:string;requestId:string;status:string;convertedAmount:number;convertedCurrency?:string};
export type IssueCode='AMOUNT_MISMATCH'|'MISSING_INVOICE'|'APPROVED_INVOICE_NOT_PAID'|'INVOICE_PAID_NO_APPROVED_PAYMENT'|'DUPLICATE_APPROVED'|'STALE_IN_QUEUE';
export type Issue={code:IssueCode;severity:'HIGH'|'MEDIUM';paymentId?:string;invoiceId?:string;requestId:string;detail:string};
export type ReconcileOpts={/** false وقتی فهرست پرداخت‌ها پنجره‌ی ناقص (truncate) است؛ بررسی «فاکتور PAID بدون پرداخت» باید جداگانه و دقیق از دیتابیس بیاید. */orphanPaidCheck?:boolean};
export function reconcile(pays:PayRow[],invs:InvRow[],now:Date,staleHours=48,opts:ReconcileOpts={}):Issue[]{
 const invById=new Map(invs.map(i=>[i.id,i])),out:Issue[]=[];
 const approvedByReq=new Map<string,PayRow[]>();
 for(const p of pays){
  const inv=p.invoiceId?invById.get(p.invoiceId):undefined;
  if(!inv)out.push({code:'MISSING_INVOICE',severity:'HIGH',paymentId:p.id,requestId:p.requestId,detail:p.reference});
  else {const expected=expectedPaymentAmount(inv,p.currency);if(!Number.isSafeInteger(expected)||expected!==p.amount){if(p.status!=='FAILED'&&p.status!=='REJECTED')out.push({code:'AMOUNT_MISMATCH',severity:'HIGH',paymentId:p.id,invoiceId:inv.id,requestId:p.requestId,detail:`${p.amount}≠${expected}`})}}
  if(p.status==='APPROVED'){
   approvedByReq.set(p.requestId,[...(approvedByReq.get(p.requestId)||[]),p]);
   if(inv&&inv.status!=='PAID')out.push({code:'APPROVED_INVOICE_NOT_PAID',severity:'HIGH',paymentId:p.id,invoiceId:inv.id,requestId:p.requestId,detail:inv.status})}
  if((FINANCE_QUEUE_STATUSES as readonly string[]).includes(p.status)&&now.getTime()-p.createdAt.getTime()>staleHours*3600e3)
   out.push({code:'STALE_IN_QUEUE',severity:'MEDIUM',paymentId:p.id,requestId:p.requestId,detail:p.reference})}
 for(const [rid,l] of approvedByReq)if(l.length>1)out.push({code:'DUPLICATE_APPROVED',severity:'HIGH',requestId:rid,detail:l.map(x=>x.reference).join(',')});
 if(opts.orphanPaidCheck!==false)for(const i of invs)if(i.status==='PAID'&&!pays.some(p=>p.invoiceId===i.id&&p.status==='APPROVED'))out.push({code:'INVOICE_PAID_NO_APPROVED_PAYMENT',severity:'HIGH',invoiceId:i.id,requestId:i.requestId,detail:String(i.convertedAmount)});
 return out.sort((a,b)=>(a.severity===b.severity?0:a.severity==='HIGH'?-1:1))}

/** فاکتورهای PAID که هیچ پرداخت APPROVED ندارند؛ ورودی دوم = شناسه‌ی فاکتورهایی که طبق دیتابیس پرداخت تأییدشده دارند. */
export function orphanPaidIssues(paidInvs:InvRow[],invoiceIdsWithApproved:ReadonlySet<string>):Issue[]{
 return paidInvs.filter(i=>i.status==='PAID'&&!invoiceIdsWithApproved.has(i.id)).map(i=>({code:'INVOICE_PAID_NO_APPROVED_PAYMENT' as const,severity:'HIGH' as const,invoiceId:i.id,requestId:i.requestId,detail:String(i.convertedAmount)}))}
/** ادغام فهرست مغایرت‌ها بدون تکرار (کلید = نوع + پرداخت + فاکتور + پرونده)، با حفظ ترتیب شدت. */
export function mergeIssues(...lists:Issue[][]):Issue[]{
 const seen=new Set<string>(),out:Issue[]=[];
 for(const l of lists)for(const i of l){const k=[i.code,i.paymentId||'',i.invoiceId||'',i.requestId].join('|');if(!seen.has(k)){seen.add(k);out.push(i)}}
 return out.sort((a,b)=>(a.severity===b.severity?0:a.severity==='HIGH'?-1:1))}
/** پرونده‌هایی که طبق شمارش دیتابیس بیش از یک پرداخت APPROVED دارند. */
export function duplicateApprovedIssues(groups:{requestId:string;count:number}[]):Issue[]{
 return groups.filter(g=>g.count>1).map(g=>({code:'DUPLICATE_APPROVED' as const,severity:'HIGH' as const,requestId:g.requestId,detail:`${g.count} approved`}))}
