import {createHash} from 'node:crypto';

export const normalizeBankTrace=(v:string)=>v.trim().toUpperCase().replace(/[^A-Z0-9\-_/]/g,'').slice(0,40);
export const isSafeManualReceipt=(v:string)=>/^[A-Z0-9\-_/]{4,40}$/.test(normalizeBankTrace(v));
export const receiptFingerprint=(requestId:string,trace:string)=>createHash('sha256').update(requestId+'|'+normalizeBankTrace(trace)).digest('hex');

/** مهلت تحمل اختلاف ساعت (ms) بین ساعت اعلام‌شدهٔ پرداخت و زمان صدور فاکتور. */
export const RECEIPT_BEFORE_INVOICE_TOLERANCE_MS=10*60_000;
/**
 * پرداختی که پیش از صدور «اولین» فاکتور پرونده انجام شده نمی‌تواند برای همین فاکتور باشد
 * (نشانهٔ استفادهٔ مجدد از رسید قدیمی). مرجع، قدیمی‌ترین فاکتور پرونده است تا بازصدور فاکتور،
 * پرداخت واقعی پیشین را به‌اشتباه رد نکند.
 */
export const isPaidBeforeInvoice=(paidAt:Date,firstInvoiceIssuedAt:Date,toleranceMs=RECEIPT_BEFORE_INVOICE_TOLERANCE_MS)=>paidAt.getTime()<firstInvoiceIssuedAt.getTime()-toleranceMs;
