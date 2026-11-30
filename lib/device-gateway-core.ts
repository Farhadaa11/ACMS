// Stage 41: لایهٔ اتصال دستگاه‌های بیومتریک (چهره و اثر انگشت) مستقل از تولیدکننده.
// اصل: دستگاه خودش تطبیق را انجام می‌دهد و فقط «نتیجه» (MATCH/NO_MATCH + امتیاز + liveness) می‌فرستد. قالب بیومتریک یا تصویر خام هرگز پذیرفته نمی‌شود.
// هر درخواست با HMAC-SHA256 روی (timestamp.nonce.body) با رمز اختصاصی همان دستگاه امضا می‌شود؛ زمان و nonce برای جلوگیری از replay بررسی می‌شوند.
import {createHmac,timingSafeEqual} from 'node:crypto';

export type BioKind='FACE'|'FINGERPRINT';
export type DeviceEvent={appointmentRef:string;kind:BioKind;result:'MATCH'|'NO_MATCH'|'ERROR';score:number;liveness?:boolean};
export const FORBIDDEN_FIELDS=['template','image','photo','raw','wsq','iso19794','minutiae','embedding'] as const;
export const MAX_SKEW_MS=60_000;
export const EVENT_TTL_MS=10*60_000;
export const DEFAULT_THRESHOLDS={FACE:0.8,FINGERPRINT:0.7} as const;

export const signRequest=(secret:string,ts:string,nonce:string,rawBody:string)=>createHmac('sha256',secret).update(ts+'.'+nonce+'.'+rawBody).digest('hex');
export function verifySignature(secret:string,ts:string,nonce:string,rawBody:string,sigHex:string):boolean{
 if(!/^[0-9a-f]{64}$/i.test(sigHex||''))return false;
 const a=Buffer.from(signRequest(secret,ts,nonce,rawBody),'hex'),b=Buffer.from(sigHex,'hex');return a.length===b.length&&timingSafeEqual(a,b)}

export type SeenNonces={has(k:string):boolean;add(k:string,expiresAt:number):void};
/** حافظهٔ ساده برای یک instance. در استقرار چندسرویسی باید با ذخیرهٔ مشترک (Redis/DB) جایگزین شود. */
export function memoryNonces():SeenNonces{const m=new Map<string,number>();
 return{has(k){const e=m.get(k);if(e===undefined)return false;if(e<Date.now()){m.delete(k);return false}return true},
  add(k,exp){if(m.size>5000){const now=Date.now();for(const [kk,e] of m)if(e<now)m.delete(kk)}m.set(k,exp)}}}

export type AuthResult={ok:true}|{ok:false;reason:'BAD_TIMESTAMP'|'REPLAY'|'BAD_SIGNATURE'|'BAD_NONCE'};
export function authenticateDevice(o:{secret:string;ts:string;nonce:string;rawBody:string;sig:string;now?:number;seen:SeenNonces}):AuthResult{
 const now=o.now??Date.now();const t=Number(o.ts);
 if(!Number.isFinite(t)||Math.abs(now-t)>MAX_SKEW_MS)return{ok:false,reason:'BAD_TIMESTAMP'};
 if(!/^[A-Za-z0-9_-]{16,64}$/.test(o.nonce||''))return{ok:false,reason:'BAD_NONCE'};
 if(!verifySignature(o.secret,o.ts,o.nonce,o.rawBody,o.sig))return{ok:false,reason:'BAD_SIGNATURE'};
 const key=o.nonce;if(o.seen.has(key))return{ok:false,reason:'REPLAY'};o.seen.add(key,now+2*MAX_SKEW_MS);return{ok:true}}

/** رمز دستگاه‌ها از env: DEVICE_SECRETS={"سریال":"رمز"}. هر دستگاه رمز جدا دارد. */
export function parseDeviceSecrets(raw:string|undefined):Record<string,string>{
 try{const o=JSON.parse(raw||'{}');if(!o||typeof o!=='object'||Array.isArray(o))return{};
  const out:Record<string,string>={};for(const [k,v] of Object.entries(o))if(typeof v==='string'&&v.length>=32)out[k]=v;return out}catch{return{}}}

export function parseEvent(body:unknown):{ok:true;event:DeviceEvent}|{ok:false;error:string}{
 if(!body||typeof body!=='object'||Array.isArray(body))return{ok:false,error:'BAD_BODY'};
 const o=body as Record<string,unknown>;
 for(const k of Object.keys(o))if((FORBIDDEN_FIELDS as readonly string[]).includes(k.toLowerCase()))return{ok:false,error:'RAW_BIOMETRIC_REJECTED'};
 if(typeof o.appointmentRef!=='string'||!/^[A-Za-z0-9-]{4,40}$/.test(o.appointmentRef))return{ok:false,error:'BAD_APPOINTMENT_REF'};
 if(o.kind!=='FACE'&&o.kind!=='FINGERPRINT')return{ok:false,error:'BAD_KIND'};
 if(o.result!=='MATCH'&&o.result!=='NO_MATCH'&&o.result!=='ERROR')return{ok:false,error:'BAD_RESULT'};
 const score=Number(o.score);if(!Number.isFinite(score)||score<0||score>1)return{ok:false,error:'BAD_SCORE'};
 return{ok:true,event:{appointmentRef:o.appointmentRef,kind:o.kind,result:o.result,score,liveness:o.liveness===true}}}

export type StoredEvent=DeviceEvent&{at:Date};
/** چهره: MATCH + امتیاز ≥ آستانه + liveness. اثر انگشت: MATCH + امتیاز ≥ آستانه. فقط جدیدترین رویداد هر نوع در بازهٔ TTL معتبر است. */
export function evaluateBiometrics(events:StoredEvent[],now:Date,th:{FACE:number;FINGERPRINT:number}=DEFAULT_THRESHOLDS){
 const latest=(k:BioKind)=>events.filter(e=>e.kind===k&&now.getTime()-e.at.getTime()<=EVENT_TTL_MS&&e.at.getTime()<=now.getTime()+MAX_SKEW_MS).sort((a,b)=>b.at.getTime()-a.at.getTime())[0];
 const f=latest('FACE'),p=latest('FINGERPRINT');
 return{faceVerified:!!f&&f.result==='MATCH'&&f.score>=th.FACE&&f.liveness===true,fingerprintVerified:!!p&&p.result==='MATCH'&&p.score>=th.FINGERPRINT}}

// ---------- ذخیرهٔ مشترک nonce (چندسروری) ----------
/** claim باید اتمی باشد: فقط یک فراخوان برای هر کلید true می‌گیرد (مثلاً INSERT با کلید یکتا در DB یا SET NX در Redis). خطا = fail-closed. */
export type NonceStore={claim(key:string,expiresAt:number):Promise<boolean>};
export function memoryNonceStore():NonceStore{const m=new Map<string,number>();
 return{async claim(k,exp){const now=Date.now();for(const [kk,e] of m)if(e<now)m.delete(kk);if(m.has(k))return false;m.set(k,exp);return true}}}
export async function authenticateDeviceAsync(o:{secret:string;ts:string;nonce:string;rawBody:string;sig:string;now?:number;store:NonceStore}):Promise<AuthResult>{
 const now=o.now??Date.now();const t=Number(o.ts);
 if(!Number.isFinite(t)||Math.abs(now-t)>MAX_SKEW_MS)return{ok:false,reason:'BAD_TIMESTAMP'};
 if(!/^[A-Za-z0-9_-]{16,64}$/.test(o.nonce||''))return{ok:false,reason:'BAD_NONCE'};
 if(!verifySignature(o.secret,o.ts,o.nonce,o.rawBody,o.sig))return{ok:false,reason:'BAD_SIGNATURE'};
 let fresh=false;try{fresh=await o.store.claim(o.nonce,now+2*MAX_SKEW_MS)}catch{fresh=false}
 return fresh?{ok:true}:{ok:false,reason:'REPLAY'}}
