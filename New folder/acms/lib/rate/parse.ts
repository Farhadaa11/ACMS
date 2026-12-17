// تجزیه‌ی پاسخ سرویس‌دهنده‌ی نرخ و بررسی‌های سلامت (خالص و قابل تست).
export type ParseCfg={path:string;unit:'rial'|'toman';timestampPath?:string};
export type ParseOk={ok:true;rate:number;providerTime?:Date};export type ParseErr={ok:false;error:string};
export function getPath(obj:any,path:string):unknown{
 if(!/^[A-Za-z0-9_\-\.\[\]]{1,120}$/.test(path))return undefined;
 let cur=obj;for(const k of path.replace(/\[(\d+)\]/g,'.$1').split('.').filter(Boolean)){if(cur==null||typeof cur!=='object')return undefined;cur=(cur as any)[k]}return cur}
/** رشته‌هایی مثل «۱٬۰۵۰٬۰۰۰» یا "105,000" یا عدد خام را به عدد تبدیل می‌کند؛ هر چیز مبهم → NaN. */
export function toNumber(v:unknown):number{
 if(typeof v==='number')return v;if(typeof v!=='string')return NaN;
 const fa='۰۱۲۳۴۵۶۷۸۹',ar='٠١٢٣٤٥٦٧٨٩';
 const s=v.trim().replace(/[۰-۹]/g,d=>String(fa.indexOf(d))).replace(/[٠-٩]/g,d=>String(ar.indexOf(d))).replace(/[,٬\s]/g,'');
 return /^\d+(\.\d+)?$/.test(s)?Number(s):NaN}
export function parseProviderResponse(json:unknown,cfg:ParseCfg):ParseOk|ParseErr{
 const raw=getPath(json,cfg.path);if(raw===undefined)return{ok:false,error:'مسیر مقدار نرخ در پاسخ سرویس‌دهنده یافت نشد.'};
 let n=toNumber(raw);if(!Number.isFinite(n)||n<=0)return{ok:false,error:'مقدار نرخ در پاسخ نامعتبر است.'};
 if(cfg.unit==='rial')n=n/10;n=Math.round(n);
 if(!Number.isSafeInteger(n)||n<=0)return{ok:false,error:'نرخ پس از تبدیل واحد نامعتبر است.'};
 let providerTime:Date|undefined;
 if(cfg.timestampPath){const t=getPath(json,cfg.timestampPath);const d=typeof t==='number'?new Date(t<1e12?t*1000:t):typeof t==='string'?new Date(t):undefined;if(d&&!isNaN(d.getTime()))providerTime=d}
 return{ok:true,rate:n,providerTime}}
export const SANITY={min:1_000,max:100_000_000}; // محدوده‌ی عقلانی تومان/دلار؛ بیرون از آن رد می‌شود
export function sanityCheck(rate:number,prev:number|null,maxJumpPercent:number):{ok:true}|{ok:false;reason:string}{
 if(rate<SANITY.min||rate>SANITY.max)return{ok:false,reason:'نرخ خارج از محدوده‌ی منطقی است.'};
 if(prev&&maxJumpPercent>0){const j=Math.abs(rate-prev)/prev*100;if(j>maxJumpPercent)return{ok:false,reason:`جهش ${j.toFixed(1)}٪ نسبت به نرخ قبلی (حد مجاز ${maxJumpPercent}٪).`}}
 return{ok:true}}
