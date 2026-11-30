// محدودکننده‌ی نرخ درخواست در حافظه‌ی پردازش (پنجره‌ی ثابت). برای استقرار چندنمونه‌ای باید به Redis منتقل شود.
import {pickClientIp,trustedHops} from './http-core';
const hits=new Map<string,{n:number;reset:number}>();
export function rateLimit(key:string,max:number,windowMs:number):{ok:boolean;retryAfter:number}{
 const now=Date.now();let h=hits.get(key);
 if(!h||h.reset<=now){h={n:0,reset:now+windowMs};hits.set(key,h)}
 h.n++;if(hits.size>5000){for(const [k,v] of hits)if(v.reset<=now)hits.delete(k)}
 return{ok:h.n<=max,retryAfter:Math.ceil((h.reset-now)/1000)}}
/** IP کلاینت؛ فقط هدرهای پراکسی مورد اعتماد (TRUSTED_PROXY_HOPS، پیش‌فرض ۱). */
export const clientIp=(req:Request)=>pickClientIp(req.headers.get('x-forwarded-for'),req.headers.get('x-real-ip'),trustedHops());
