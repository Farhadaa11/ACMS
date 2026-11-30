// نونس یک‌بارمصرف و امضاشده برای آپلود: توکن = base64url(userId|exp|rand).HMAC. هر توکن فقط یک‌بار و تا ۱۰ دقیقه معتبر است.
// جلوگیری از بازپخش یک درخواست آپلود ضبط‌شده. «یک‌بارمصرف بودن» با مجموعهٔ used (در مسیر: جدول RateBucket/حافظه) اعمال می‌شود.
import {createHmac,randomBytes,timingSafeEqual} from 'crypto';
export const NONCE_TTL_MS=10*60_000;
const sig=(p:string,secret:string)=>createHmac('sha256',secret).update(p).digest('base64url');
export function issueNonce(userId:string,secret:string,now=Date.now()):string{
 const p=Buffer.from(`${userId}|${now+NONCE_TTL_MS}|${randomBytes(12).toString('hex')}`).toString('base64url');return p+'.'+sig(p,secret)}
export function checkNonce(token:string,userId:string,secret:string,now=Date.now()):{ok:true;id:string}|{ok:false}{
 const [p,s]=String(token||'').split('.');if(!p||!s)return{ok:false};
 const a=Buffer.from(sig(p,secret)),b=Buffer.from(s);if(a.length!==b.length||!timingSafeEqual(a,b))return{ok:false};
 const [uid,exp]=Buffer.from(p,'base64url').toString().split('|');if(uid!==userId||!(Number(exp)>now))return{ok:false};return{ok:true,id:p}}
