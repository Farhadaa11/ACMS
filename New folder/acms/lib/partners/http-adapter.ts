// آداپتور عمومی HTTP برای بانک/صرافی شریک (حوالهٔ بانکی). قرارداد پیش‌فرض زیر است؛ مشخصات رسمی هر بانک فقط در همین فایل تطبیق داده می‌شود.
//   POST {URL}/transfers      بدنهٔ JSON (مبالغ رشتهٔ واحد کوچک) → {externalRef,state:'ACCEPTED'|'REJECTED',message?}
//   GET  {URL}/transfers/{externalRef}                           → {state:'PENDING'|'COMPLETED'|'FAILED'}
// هر پاسخ باید با HMAC-SHA256 در هدر X-Signature امضا باشد. پاسخ نامعتبر/نامشخص = خطا (ارسال در وضعیت SUBMITTED برای تطبیق می‌ماند، هرگز تکرار کورکورانه نمی‌شود).
import type {PartnerAdapter,SubmitIn,SubmitOut} from './adapter';
import {verifySignature} from '../gov-exchange';
const REF=/^[A-Za-z0-9._-]{1,100}$/;
export type PartnerStatus='PENDING'|'COMPLETED'|'FAILED';
export const isPartnerStatus=(s:unknown):s is PartnerStatus=>s==='PENDING'||s==='COMPLETED'||s==='FAILED';
export function makeHttpAdapter(env:Record<string,string|undefined>,fetchImpl:typeof fetch=fetch):PartnerAdapter|null{
 const base=env.PARTNER_HTTP_URL,token=env.PARTNER_HTTP_TOKEN,secret=env.PARTNER_HTTP_RESPONSE_SECRET;
 let u:URL;try{u=new URL(String(base));if(u.protocol!=='https:')return null}catch{return null}
 if(!token?.trim()||!secret||secret.trim().length<16)return null;
 const root=u.toString().replace(/\/?$/,'/');
 const call=async(path:string,init:RequestInit)=>{
  const r=await fetchImpl(new URL(path,root),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(20_000),...init,headers:{authorization:'Bearer '+token,...(init.headers as any)}});
  const text=(await r.text()).slice(0,65_536);return{r,text}};
 const signed=(text:string,r:Response)=>{if(!verifySignature(text,r.headers.get('x-signature'),secret))throw new Error('PARTNER_BAD_SIGNATURE');try{return JSON.parse(text)}catch{throw new Error('PARTNER_BAD_BODY')}};
 return{name:'http',
  async submit(i:SubmitIn):Promise<SubmitOut>{
   const body=JSON.stringify({ref:i.ref,idemKey:i.idemKey,sendCur:i.sendCur,sendMinor:i.sendMinor.toString(),receiveCur:i.receiveCur,receiveMinor:i.receiveMinor.toString(),sender:i.sender,receiver:i.receiver});
   const {r,text}=await call('transfers',{method:'POST',headers:{'content-type':'application/json','idempotency-key':i.idemKey},body});
   // ۴xx قطعی (به‌جز 408/429) یعنی شریک نپذیرفته؛ هر نتیجهٔ دیگر نامشخص است و باید تطبیق شود.
   if(r.status>=400&&r.status<500&&r.status!==408&&r.status!==429)return{externalRef:'',state:'REJECTED',message:'HTTP '+r.status};
   if(r.status<200||r.status>=300)throw new Error('PARTNER_HTTP_'+r.status);
   const j=signed(text,r);
   if(j?.state==='REJECTED')return{externalRef:'',state:'REJECTED',message:typeof j.message==='string'?j.message.slice(0,200):undefined};
   if(j?.state!=='ACCEPTED'||typeof j.externalRef!=='string'||!REF.test(j.externalRef))throw new Error('PARTNER_BAD_RESPONSE');
   return{externalRef:j.externalRef,state:'ACCEPTED',message:typeof j.message==='string'?j.message.slice(0,200):undefined}},
  async status(externalRef:string):Promise<PartnerStatus>{
   if(!REF.test(externalRef))throw new Error('PARTNER_BAD_REF');
   const {r,text}=await call('transfers/'+encodeURIComponent(externalRef),{method:'GET'});
   if(r.status<200||r.status>=300)throw new Error('PARTNER_HTTP_'+r.status);
   const j=signed(text,r);if(!isPartnerStatus(j?.state))throw new Error('PARTNER_BAD_STATUS');return j.state}}}
