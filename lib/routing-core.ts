// Smart Routing (خالص و قابل آزمون): خدمت + محل سکونت + حوزهٔ هر مرکز + ظرفیت ← مرکز مناسب، همراه دلیل قابل ممیزی.
// داده از جدول‌های Consulate / ConsulateJurisdiction / ConsulateService می‌آید؛ این فایل به دیتابیس وابسته نیست.
export type Jurisdiction={countryCode:string;region?:string|null;priority:number;active:boolean};
export type CenterService={serviceCode:string;active:boolean;dailyCapacity?:number|null};
export type Center={id:string;code?:string|null;name:string;type:'EMBASSY'|'CONSULATE'|'REPRESENTATION'|string;active:boolean;
 dailyCapacity:number;           // ظرفیت کل روزانهٔ مرکز؛ ۰ = تعریف نشده (نامحدود)
 load:number;                    // نوبت/پروندهٔ ثبت‌شده برای بازهٔ سنجش (امروز یا نزدیک‌ترین روز کاری)
 jurisdictions:Jurisdiction[];services:CenterService[]};
export type Residence={countryCode:string;region?:string|null};
export type Reason='REGION_MATCH'|'COUNTRY_MATCH'|'FALLBACK_EMBASSY'|'OVERFLOW'|'WAITLIST';
export type Candidate={centerId:string;name:string;score:number;remaining:number|null;full:boolean;via:'REGION'|'COUNTRY'|'EMBASSY'};
export type RouteResult={ok:true;centerId:string;reason:Reason;waitlist:boolean;ranked:Candidate[];skipped:{centerId:string;why:'INACTIVE'|'NO_SERVICE'|'NO_JURISDICTION'}[]}
 |{ok:false;reason:'NO_CENTER'|'BAD_INPUT';skipped:{centerId:string;why:string}[]};

/** نرمال‌سازی نام منطقه: ی/ک عربی→فارسی، فاصله‌ها، حروف کوچک. */
export const norm=(s:string|null|undefined)=>(s??'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim().toLowerCase();
const cc=(s:string)=>s.trim().toUpperCase();

/** ظرفیت باقی‌ماندهٔ مرکز برای خدمت؛ null = نامحدود. کمترین سقف معتبر (خدمت و مرکز) حاکم است. */
export function remaining(c:Center,svc:CenterService):number|null{
 const caps=[svc.dailyCapacity,c.dailyCapacity].filter((x):x is number=>typeof x==='number'&&x>0);
 return caps.length?Math.max(0,Math.min(...caps)-Math.max(0,c.load)):null}

export function routeRequest(serviceCode:string,res:Residence,centers:Center[]):RouteResult{
 const skipped:{centerId:string;why:any}[]=[];
 if(!serviceCode||!res?.countryCode)return{ok:false,reason:'BAD_INPUT',skipped};
 const rc=cc(res.countryCode),rr=norm(res.region);
 const cands:(Candidate&{type:string;code:string})[]=[];
 for(const c of centers){
  if(!c.active){skipped.push({centerId:c.id,why:'INACTIVE'});continue}
  const svc=c.services.find(s=>s.serviceCode===serviceCode&&s.active);
  if(!svc){skipped.push({centerId:c.id,why:'NO_SERVICE'});continue}
  // بهترین حوزهٔ منطبق: منطقهٔ دقیق بر کل‌کشور مقدم است؛ سپس priority کوچک‌تر
  let best:{score:number;via:'REGION'|'COUNTRY'}|null=null;
  for(const j of c.jurisdictions){if(!j.active||cc(j.countryCode)!==rc)continue;
   const reg=norm(j.region);let v:'REGION'|'COUNTRY'|null=null;
   if(!reg)v='COUNTRY';else if(rr&&reg===rr)v='REGION';
   if(!v)continue;const score=(v==='REGION'?0:1000)+j.priority;if(!best||score<best.score)best={score,via:v}}
  const rem=remaining(c,svc);
  if(best)cands.push({centerId:c.id,name:c.name,score:best.score,remaining:rem,full:rem===0,via:best.via,type:c.type,code:c.code??c.id});
  else if(c.type==='EMBASSY')cands.push({centerId:c.id,name:c.name,score:10_000,remaining:rem,full:rem===0,via:'EMBASSY',type:c.type,code:c.code??c.id}); // پشتیبان: سفارت
  else skipped.push({centerId:c.id,why:'NO_JURISDICTION'})}
 if(!cands.length)return{ok:false,reason:'NO_CENTER',skipped};
 // ترتیب قطعی: امتیاز، سپس ظرفیت بیشتر (نامحدود بالاتر)، سپس کد
 const cap=(x:Candidate)=>x.remaining===null?Infinity:x.remaining;
 cands.sort((a,b)=>a.score-b.score||cap(b)-cap(a)||a.code.localeCompare(b.code));
 const ranked:Candidate[]=cands.map(({type,code,...r})=>r);
 const open=ranked.find(x=>!x.full);
 if(open){const first=ranked[0];
  const reason:Reason=open.via==='EMBASSY'?'FALLBACK_EMBASSY':open!==first?'OVERFLOW':open.via==='REGION'?'REGION_MATCH':'COUNTRY_MATCH';
  return{ok:true,centerId:open.centerId,reason,waitlist:false,ranked,skipped}}
 // همهٔ مراکز پر: پرونده گم نمی‌شود؛ به مناسب‌ترین مرکز با برچسب «لیست انتظار» می‌رود.
 return{ok:true,centerId:ranked[0].centerId,reason:'WAITLIST',waitlist:true,ranked,skipped}}

/** متن آزاد کشور اقامت ← کد ISO دو حرفی (جدول کوچک و قابل‌توسعه)؛ ناشناخته ← null و فراخوان باید پشتیبان را به‌کار ببرد، نه حدس بزند. */
const COUNTRY_NAMES:Record<string,string[]>={IR:['ir','iran','ایران','ايران'],AF:['af','afghanistan','افغانستان'],PK:['pk','pakistan','پاکستان'],TR:['tr','turkey','türkiye','ترکیه'],AE:['ae','uae','امارات']};
export function countryCodeOf(x:unknown):string|null{
 if(typeof x!=='string')return null;const v=norm(x);if(!v)return null;
 for(const [code,names] of Object.entries(COUNTRY_NAMES))if(names.some(n=>norm(n)===v))return code;
 return /^[a-z]{2}$/.test(v)?v.toUpperCase():null}
