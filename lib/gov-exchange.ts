// Stage 35.7 — کلاینت واقعی تبادل با سامانه‌های رسمی: Idempotency، Retry کنترل‌شده، اعتبارسنجی اصالت پاسخ (HMAC)، حداقل‌سازی داده.
// وابسته به دیتابیس نیست (Store تزریق می‌شود) تا با سرور HTTP واقعی آزمون شود. قرارداد API سازمان مقصد فقط در همین فایل (callGov) تغییر می‌کند.
// نشانی از env مدیر می‌آید (نه ورودی کاربر)، لذا SSRF کاربرمحور وجود ندارد؛ فقط https پذیرفته می‌شود و redirect دنبال نمی‌شود.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {govState,govIdempotencyKey,interpretExchange,type GovSystem} from './gov-integration-core';
export const MAX_ATTEMPTS=3;
export const BACKOFF_MS=[0,30_000,120_000]; // فاصلهٔ حداقل پیش از تلاش n+1
export const STALE_PENDING_MS=120_000;
export const SUBJECT_FIELDS=['fullName','fatherName','dateOfBirth','documentType','documentNumber'] as const;
export type Subject=Partial<Record<typeof SUBJECT_FIELDS[number],string>>;
export type ExchangeRow={id:string;system:string;kind:string;requestId:string;idempotencyKey:string;status:string;attempts:number;trackingId:string|null;httpStatus:number|null;errorCode:string|null;lastAttemptAt:Date|null};
export interface ExchangeStore{
 findByKey(key:string):Promise<ExchangeRow|null>;
 /** باید در تکراری‌بودن کلید، ردیف موجود را برگرداند (نه خطا). */
 createOrGet(d:{system:string;kind:string;requestId:string;idempotencyKey:string;requestedById?:string}):Promise<ExchangeRow>;
 /** تلاش اتمیک: فقط اگر وضعیت/تعداد تلاش هنوز همان است PENDING می‌کند. */
 claim(id:string,expectedStatus:string,expectedAttempts:number,now:Date):Promise<boolean>;
 finish(id:string,d:{status:string;trackingId?:string|null;httpStatus?:number|null;errorCode?:string|null}):Promise<void>}
export const minimizeSubject=(s:Record<string,unknown>):Subject=>{const o:Subject={};for(const k of SUBJECT_FIELDS){const v=s[k];if(typeof v==='string'&&v.trim())o[k]=v.trim().slice(0,120)}return o};
export function signBody(body:string,secret:string){return createHmac('sha256',secret).update(body).digest('hex')}
export function verifySignature(body:string,sig:string|null|undefined,secret:string){
 if(!sig||!/^[a-f0-9]{64}$/i.test(sig))return false;const a=Buffer.from(signBody(body,secret),'hex'),b=Buffer.from(sig,'hex');return a.length===b.length&&timingSafeEqual(a,b)}
export type Deps={store:ExchangeStore;env:Record<string,string|undefined>;fetchImpl?:typeof fetch;now?:()=>Date};
export type Outcome={outcome:'BLOCKED_NOT_CONNECTED'|'ALREADY_DONE'|'IN_PROGRESS'|'RETRY_TOO_SOON'|'MAX_ATTEMPTS'|'DONE';status:string;interpretation?:'CONFIRMED'|'REJECTED'|'UNCONFIRMED';trackingId?:string|null;exchangeId?:string;retryAfterMs?:number};
async function callGov(d:Deps,system:GovSystem,row:ExchangeRow,subject:Subject){
 const e=d.env,p=`ACMS_GOV_${system}_`;const url=new URL('inquiry',e[p+'URL']!.replace(/\/?$/,'/'));
 const payload=JSON.stringify({requestRef:row.requestId,kind:row.kind,subject});
 try{
  const r=await(d.fetchImpl||fetch)(url,{method:'POST',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15_000),
   headers:{'content-type':'application/json',authorization:'Bearer '+e[p+'TOKEN'],'idempotency-key':row.idempotencyKey,'x-authorization-ref':e[p+'AUTHORIZATION_REF']!},body:payload});
  const text=(await r.text()).slice(0,65_536);
  if(r.status<200||r.status>=300)return{status:'ERROR',httpStatus:r.status,errorCode:'HTTP_'+r.status};
  if(!verifySignature(text,r.headers.get('x-signature'),e[p+'RESPONSE_SECRET']!))return{status:'UNCONFIRMED',httpStatus:r.status,errorCode:'BAD_SIGNATURE'};
  let j:any;try{j=JSON.parse(text)}catch{return{status:'UNCONFIRMED',httpStatus:r.status,errorCode:'BAD_BODY'}}
  const trackingId=typeof j?.trackingId==='string'&&/^[A-Za-z0-9._-]{1,100}$/.test(j.trackingId)?j.trackingId:undefined;
  const result=j?.result==='MATCH'||j?.result==='NO_MATCH'?j.result as 'MATCH'|'NO_MATCH':undefined;
  const st=interpretExchange({ok:true,httpStatus:r.status,authentic:true,trackingId,result});
  return{status:st,httpStatus:r.status,trackingId:trackingId??null,errorCode:st==='UNCONFIRMED'?'NO_TRACKING_OR_RESULT':null}
 }catch(err:any){return{status:'ERROR',errorCode:err?.name==='TimeoutError'?'TIMEOUT':'NETWORK'}}}
export async function performExchange(d:Deps,i:{system:GovSystem;kind:string;requestId:string;subject:Record<string,unknown>;requestedById?:string}):Promise<Outcome>{
 const now=(d.now||(()=>new Date()))();
 if(govState(i.system,d.env).status==='NOT_CONNECTED')return{outcome:'BLOCKED_NOT_CONNECTED',status:'NOT_CONNECTED'};
 const key=govIdempotencyKey(i.system,i.requestId,i.kind);
 const row=await d.store.createOrGet({system:i.system,kind:i.kind,requestId:i.requestId,idempotencyKey:key,requestedById:i.requestedById});
 if(row.status==='CONFIRMED'||row.status==='REJECTED')return{outcome:'ALREADY_DONE',status:row.status,interpretation:row.status,trackingId:row.trackingId,exchangeId:row.id};
 if(row.status==='PENDING'&&row.lastAttemptAt&&now.getTime()-row.lastAttemptAt.getTime()<STALE_PENDING_MS)return{outcome:'IN_PROGRESS',status:'PENDING',exchangeId:row.id};
 if(row.attempts>=MAX_ATTEMPTS)return{outcome:'MAX_ATTEMPTS',status:row.status,exchangeId:row.id};
 if(row.lastAttemptAt){const wait=BACKOFF_MS[Math.min(row.attempts,BACKOFF_MS.length-1)]-(now.getTime()-row.lastAttemptAt.getTime());if(wait>0)return{outcome:'RETRY_TOO_SOON',status:row.status,exchangeId:row.id,retryAfterMs:wait}}
 if(!await d.store.claim(row.id,row.status,row.attempts,now))return{outcome:'IN_PROGRESS',status:'PENDING',exchangeId:row.id};
 const res=await callGov(d,i.system,{...row,attempts:row.attempts+1},minimizeSubject(i.subject));
 await d.store.finish(row.id,res);
 return{outcome:'DONE',status:res.status,interpretation:res.status==='CONFIRMED'||res.status==='REJECTED'||res.status==='UNCONFIRMED'?res.status:'UNCONFIRMED',trackingId:(res as any).trackingId??null,exchangeId:row.id}}
