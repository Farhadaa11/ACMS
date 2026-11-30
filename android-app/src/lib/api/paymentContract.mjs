const PAYMENT_MODES = new Set(['OFF','MANUAL','GATEWAY','BOTH','DEMO']);
const INVOICE_STATUSES = new Set(['ISSUED','PENDING_APPROVAL','PAID','VOID','EXPIRED','CANCELLED','CANCELED']);
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const safeText = (v, max=160) => typeof v === 'string' && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v);
const safeNonBlank = (v, max=160) => safeText(v,max) && v.trim().length > 0;
const safeOptionalText = (v, max=160) => v === undefined || v === null || safeText(v,max);
const safeOptionalNonBlank = (v, max=160) => v === undefined || v === null || (safeText(v,max) && v.trim().length > 0 && v === v.trim());
const finiteNonNegative = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const validDate = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v));
function fail(message){ throw new Error(message); }
export function parsePaymentConfig(value){
  if(!isRecord(value)||!PAYMENT_MODES.has(value.mode)||typeof value.gatewayAvailable!=='boolean') fail('تنظیمات پرداخت سرور معتبر نیست.');
  if(value.bank!==null&&value.bank!==undefined){
    if(!isRecord(value.bank)||!safeOptionalText(value.bank.bankName,120)||!safeOptionalText(value.bank.accountName,120)||!safeOptionalText(value.bank.accountNumber,80)||!safeOptionalText(value.bank.iban,80)) fail('اطلاعات بانکی سرور معتبر نیست.');
  }
  const bank=value.bank?{bankName:value.bank.bankName,accountName:value.bank.accountName,accountNumber:value.bank.accountNumber,iban:value.bank.iban}:null;
  return {mode:value.mode,bank,gatewayAvailable:value.gatewayAvailable};
}
export function parseInvoicesResponse(value){
  if(!isRecord(value)||!Array.isArray(value.invoices)||value.invoices.length>100) fail('فهرست فاکتورهای سرور معتبر نیست.');
  const seen=new Set();
  const invoices=value.invoices.map((inv)=>{
    if(!isRecord(inv)||!safeNonBlank(inv.number,80)||!safeText(inv.status,40)||!INVOICE_STATUSES.has(inv.status)||!finiteNonNegative(inv.convertedRial)||!finiteNonNegative(inv.originalUsdCents)||!finiteNonNegative(inv.discountUsdCents)||!finiteNonNegative(inv.discountRial)||!finiteNonNegative(inv.exchangeRate)||!validDate(inv.issuedAt)||!validDate(inv.validUntil)||inv.currency!=='IRR'||!Array.isArray(inv.lineItems)||inv.lineItems.length>100) fail('اطلاعات فاکتور سرور معتبر نیست.');
    const invoiceKey=inv.number.trim().toLowerCase();
    if(seen.has(invoiceKey)) fail('شماره فاکتور تکراری است.'); seen.add(invoiceKey);
    const lineItems=inv.lineItems.map((line)=>{
      if(!isRecord(line)||!safeNonBlank(line.code,80)||!safeNonBlank(line.title,180)||!finiteNonNegative(line.quantity)||!finiteNonNegative(line.unitAmount)||!finiteNonNegative(line.amount)||line.currency!=='IRR') fail('ردیف فاکتور معتبر نیست.');
      return {code:line.code,title:line.title,quantity:line.quantity,unitAmount:line.unitAmount,amount:line.amount,currency:line.currency};
    });
    return {number:inv.number,status:inv.status,originalUsdCents:inv.originalUsdCents,discountUsdCents:inv.discountUsdCents,discountRial:inv.discountRial,exchangeRate:inv.exchangeRate,convertedRial:inv.convertedRial,lineItems,currency:inv.currency,issuedAt:inv.issuedAt,validUntil:inv.validUntil};
  });
  return {invoices};
}
export function parsePaymentStartResponse(value){
  if(!isRecord(value)||!safeOptionalNonBlank(value.reference,100)||!safeOptionalNonBlank(value.status,40)||!safeOptionalNonBlank(value.error,300)||!safeOptionalNonBlank(value.code,80)||!safeOptionalNonBlank(value.redirectUrl,2048)) fail('پاسخ شروع پرداخت معتبر نیست.');
  if(value.redirectUrl!==undefined){try{const url=new URL(value.redirectUrl);const host=url.hostname.toLowerCase();const localHost=host==='localhost'||host.endsWith('.localhost')||host.endsWith('.local')||host.endsWith('.internal');const ipLiteral=/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)||host.startsWith('[');if(url.protocol!=='https:'||url.username||url.password||url.port||localHost||ipLiteral||!host.includes('.')||host.endsWith('.')||host.split('.').some(label=>!label||label.length>63||label.startsWith('-')||label.endsWith('-')))fail('نشانی درگاه پرداخت معتبر نیست.');}catch{fail('نشانی درگاه پرداخت معتبر نیست.');}}
  if(!value.reference&&!value.status&&!value.redirectUrl&&!value.error) fail('پاسخ شروع پرداخت ناقص است.');
  return {reference:value.reference,status:value.status,error:value.error,code:value.code,redirectUrl:value.redirectUrl};
}
