import {parseTd3,expiryStatus} from './mrz';
/** اتصال اختیاری به OCR داخلی/خودمیزبان؛ بدون پیکربندی، هیچ تصویر هویتی به سرویس ثالث ارسال نمی‌شود. */
const ALLOWED=['fullName','fatherName','documentNumber','birthDate','nationality','expiryDate','issuingCountry','mrz','paymentDate','amount','amountCurrency','traceNumber','bankName'] as const;
export async function extractIdentityText(bytes:Buffer,mime:string,documentType:string):Promise<{status:string;data:Record<string,string>}>{
 const endpoint=process.env.ACMS_OCR_URL;const token=process.env.ACMS_OCR_TOKEN;
 if(!endpoint)return{status:'MANUAL_REQUIRED',data:{}};
 const url=ocrEndpoint();if(!url)return{status:'ERROR',data:{}};
 try{
  const response=await fetch(url,{method:'POST',redirect:'error',headers:{'content-type':mime,'x-document-type':documentType,...(token?{authorization:`Bearer ${token}`}:{})},body:new Uint8Array(bytes),signal:AbortSignal.timeout(20_000),cache:'no-store'});
  if(!response.ok)return{status:'ERROR',data:{}};
  const raw=await response.json();const data:Record<string,string>={};
  for(const key of ALLOWED){const v=raw?.fields?.[key]??raw?.[key];if(typeof v==='string'&&v.trim().length<=180)data[key]=v.trim()}
  // پاسپورت: اگر MRZ برگشت، ارقام کنترلی و انقضا سنجیده می‌شود. نتیجه فقط راهنمای کارمند است؛ تأیید نهایی با بررسی انسانی.
  if(documentType==='PASSPORT'&&data.mrz){const m=parseTd3(data.mrz);data.mrzValid=m.ok?'1':'0';if(!m.ok)data.mrzErrors=m.errors.join(',');
   if(m.ok){if(m.docNumber)data.documentNumber=data.documentNumber||m.docNumber;if(m.birthDate)data.birthDate=data.birthDate||m.birthDate;if(m.expiryDate){data.expiryDate=m.expiryDate;data.expiry=expiryStatus(m.expiryDate)}}}
  return{status:Object.keys(data).length?'EXTRACTED':'MANUAL_REQUIRED',data};
 }catch{return{status:'ERROR',data:{}}}
}

/** آدرس OCR را اعتبارسنجی می‌کند: در production فقط https (توکن Bearer و تصویر رسید نباید روی HTTP ساده بروند). */
function ocrEndpoint():URL|null{
 const endpoint=process.env.ACMS_OCR_URL;if(!endpoint)return null;
 try{const url=new URL(endpoint);if(url.protocol!=='https:'&&!(url.protocol==='http:'&&process.env.NODE_ENV!=='production'))return null;if(url.username||url.password)return null;return url}catch{return null}
}
const MAX_OCR_RESPONSE=64*1024;
/** OCR رسید پرداخت؛ فقط به endpoint داخلی ACMS_OCR_URL ارسال می‌شود. */
export async function extractPaymentReceiptText(bytes:Buffer,mime:string):Promise<{status:string;data:Record<string,string>}>{
 if(!process.env.ACMS_OCR_URL)return{status:'MANUAL_REQUIRED',data:{}};
 const url=ocrEndpoint();if(!url)return{status:'ERROR',data:{}};
 const token=process.env.ACMS_OCR_TOKEN;
 try{
  // redirect:'error' → هدر Authorization هرگز به میزبان دیگری هدایت نمی‌شود (جلوگیری از نشت توکن/تصویر).
  const response=await fetch(url,{method:'POST',redirect:'error',headers:{'content-type':mime,'x-document-type':'PAYMENT_RECEIPT',...(token?{authorization:`Bearer ${token}`}:{})},body:new Uint8Array(bytes),signal:AbortSignal.timeout(20000),cache:'no-store'});
  if(!response.ok)return{status:'ERROR',data:{}};
  const declared=Number(response.headers.get('content-length')||0);if(declared>MAX_OCR_RESPONSE)return{status:'ERROR',data:{}};
  const text=await response.text();if(text.length>MAX_OCR_RESPONSE)return{status:'ERROR',data:{}};
  const raw=JSON.parse(text);const data:Record<string,string>={};
  for(const k of ['paymentDate','amount','traceNumber','bankName','amountCurrency']){const v=raw?.fields?.[k]??raw?.[k];if((typeof v==='string'||(typeof v==='number'&&Number.isSafeInteger(v)&&v>=0))&&String(v).trim().length<=180)data[k]=String(v).trim()}
  return{status:['paymentDate','amount','traceNumber','bankName'].some(k=>!!data[k])?'EXTRACTED':'MANUAL_REQUIRED',data};
 }catch{return{status:'ERROR',data:{}}}
}
