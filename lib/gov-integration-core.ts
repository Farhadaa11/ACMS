// Stage 35.7 — وضعیت صادقانهٔ اتصال به سامانه‌های رسمی. هستهٔ خالص و بدون شبکه/دیتابیس.
// قانون: بدون API رسمی + مجوز کتبی + احراز هویت مورد تأیید سازمان مقصد، وضعیت همیشه NOT_CONNECTED است.
// پیکربندی به‌تنهایی هرگز «CONNECTED» نمی‌شود؛ حداکثر CONFIGURED_NOT_VERIFIED تا وقتی تبادل واقعی تأییدشده ثبت شود.
import {createHash} from 'node:crypto';
export const GOV_SYSTEMS=['MOFA','MOI','IDENTITY_REGISTRY','PASSPORT_TAZKIRA','BIOMETRIC'] as const;
export type GovSystem=typeof GOV_SYSTEMS[number];
export const GOV_TITLE_FA:Record<GovSystem,string>={MOFA:'وزارت امور خارجه افغانستان',MOI:'وزارت امور داخله افغانستان',IDENTITY_REGISTRY:'سامانهٔ رسمی ثبت و بررسی هویت',PASSPORT_TAZKIRA:'سامانهٔ رسمی پاسپورت و تذکره',BIOMETRIC:'سامانهٔ بیومتریک مورد تأیید مرجع ذی‌صلاح'};
export type GovStatus='NOT_CONNECTED'|'CONFIGURED_NOT_VERIFIED';
export type GovState={system:GovSystem;title:string;status:GovStatus;label:string;missing:string[]};
const KEYS=['URL','TOKEN','AUTHORIZATION_REF','RESPONSE_SECRET'] as const;
const httpsOnly=(v?:string)=>{try{return new URL(String(v)).protocol==='https:'}catch{return false}};
/** env: ACMS_GOV_<SYSTEM>_URL (https)، _TOKEN، _AUTHORIZATION_REF (شمارهٔ مجوز کتبی)، _RESPONSE_SECRET (راز امضای HMAC پاسخ، حداقل ۱۶ نویسه). */
export function govState(system:GovSystem,env:Record<string,string|undefined>=process.env):GovState{
 const missing:string[]=[];
 for(const k of KEYS){const v=env[`ACMS_GOV_${system}_${k}`];if(!v||!v.trim()||(k==='URL'&&!httpsOnly(v))||(k==='RESPONSE_SECRET'&&v.trim().length<16))missing.push(k)}
 const status:GovStatus=missing.length?'NOT_CONNECTED':'CONFIGURED_NOT_VERIFIED';
 return{system,title:GOV_TITLE_FA[system],status,missing,label:status==='NOT_CONNECTED'?'NOT CONNECTED — NOT VERIFIED':'CONFIGURED — NOT VERIFIED (تبادل واقعی تأییدنشده)'}}
export const allGovStates=(env:Record<string,string|undefined>=process.env)=>GOV_SYSTEMS.map(s=>govState(s,env));
/** کلید یکتا برای جلوگیری از ارسال تکراری یک استعلام برای یک پرونده. */
export const govIdempotencyKey=(system:GovSystem,requestId:string,kind:string)=>createHash('sha256').update([system,requestId,kind].join('|')).digest('hex');
export type GovExchange={ok:boolean;httpStatus?:number;authentic?:boolean;trackingId?:string;result?:'MATCH'|'NO_MATCH'};
/** خطای ارتباطی، پاسخ غیراصیل یا بی‌شناسهٔ پیگیری هرگز تأیید هویت نیست. فقط MATCH معتبر = CONFIRMED. */
export function interpretExchange(x:GovExchange):'CONFIRMED'|'REJECTED'|'UNCONFIRMED'{
 if(!x.ok||x.authentic!==true||!x.trackingId||!(x.httpStatus&&x.httpStatus>=200&&x.httpStatus<300))return'UNCONFIRMED';
 return x.result==='MATCH'?'CONFIRMED':x.result==='NO_MATCH'?'REJECTED':'UNCONFIRMED'}
