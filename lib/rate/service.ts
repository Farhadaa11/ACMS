import {db} from '../db';import {parseProviderResponse,sanityCheck,type ParseCfg} from './parse';import {pickUsableRate,type Cand,type Pick} from './policy';import {isAllowedTgjuUrl,parseTgjuDollarPage,TGJU_MAX_BYTES} from './tgju';
// ---- پیکربندی سرویس‌دهنده (فقط از env؛ نشانی و کلید هرگز از مرورگر یا پنل تغییر نمی‌کند → بدون SSRF) ----
export function providerConfig(){
 const url=process.env.RATE_PROVIDER_URL||'';const mode=(process.env.RATE_PROVIDER_AUTH_MODE||'none') as 'none'|'header'|'query';
 const rawFormat=(process.env.RATE_PROVIDER_FORMAT||'').trim().toLowerCase();const format=(rawFormat==='tgju-html'||(!rawFormat&&isAllowedTgjuUrl(url))?'tgju-html':'json') as 'json'|'tgju-html';const maxObsDays=Math.max(1,Math.min(30,Number(process.env.RATE_PROVIDER_MAX_OBS_AGE_DAYS)||4));
 return{format,maxObsDays,configured:!!url&&(format==='tgju-html'||!!process.env.RATE_PROVIDER_JSON_PATH),url,mode,authName:process.env.RATE_PROVIDER_AUTH_NAME||'',authPrefix:process.env.RATE_PROVIDER_AUTH_PREFIX||'',apiKey:process.env.RATE_PROVIDER_API_KEY||'',
  name:process.env.RATE_PROVIDER_NAME||'free-market-provider',
  parse:{path:process.env.RATE_PROVIDER_JSON_PATH||'',unit:(process.env.RATE_PROVIDER_UNIT==='rial'?'rial':'toman') as 'rial'|'toman',timestampPath:process.env.RATE_PROVIDER_TIMESTAMP_PATH||undefined} as ParseCfg}}
export async function getSettings(){return db.rateSetting.upsert({where:{id:'default'},update:{},create:{id:'default'}})}
let running=false;
export type RefreshResult={ok:boolean;message:string;rate?:number;status?:string;skipped?:boolean};
export async function refreshRate(trigger:'SCHEDULER'|'MANUAL'|'CRON',by?:string,force=false):Promise<RefreshResult>{
 const cfg=providerConfig();const st=await getSettings();
 if(!cfg.configured)return log(false,'سرویس‌دهنده‌ی نرخ در env پیکربندی نشده است (RATE_PROVIDER_URL و RATE_PROVIDER_JSON_PATH، یا RATE_PROVIDER_FORMAT=tgju-html).',trigger);
 if(trigger!=='MANUAL'&&!st.autoFetch)return{ok:true,skipped:true,message:'دریافت خودکار غیرفعال است.'};
 // قفل نرم برای جلوگیری از دریافت هم‌زمان (چند نمونه / تکرار تایمر)
 if(running)return{ok:true,skipped:true,message:'دریافت دیگری در حال اجراست.'};
 if(!force&&st.lastAttemptAt&&Date.now()-st.lastAttemptAt.getTime()<4.5*60000)return{ok:true,skipped:true,message:'کمتر از ۵ دقیقه از آخرین تلاش گذشته است.'};
 running=true;const t0=Date.now();
 try{
  await db.rateSetting.update({where:{id:'default'},data:{lastAttemptAt:new Date()}});
  let url=cfg.url;const headers:Record<string,string>={accept:'application/json','user-agent':'ACMS-rate-fetcher/2.0'};
  if(!/^https:\/\//.test(url)&&process.env.NODE_ENV==='production')return log(false,'نشانی سرویس‌دهنده باید https باشد.',trigger);
  if(cfg.format==='tgju-html'){if(!isAllowedTgjuUrl(url))return log(false,'نشانی tgju نامعتبر است (فقط https://www.tgju.org/profile/...).',trigger);headers.accept='text/html'}
  if(cfg.mode==='header'&&cfg.authName)headers[cfg.authName]=cfg.authPrefix+cfg.apiKey;
  if(cfg.mode==='query'&&cfg.authName)url+=(url.includes('?')?'&':'?')+encodeURIComponent(cfg.authName)+'='+encodeURIComponent(cfg.apiKey);
  const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),10000);
  let res:Response;try{res=await fetch(url,{headers,signal:ctl.signal,cache:'no-store',redirect:'error'})}catch(e:any){return log(false,'خطای اتصال: '+(e?.name==='AbortError'?'پایان مهلت ۱۰ ثانیه':'عدم دسترسی به سرویس‌دهنده'),trigger,undefined,Date.now()-t0)}finally{clearTimeout(to)}
  if(!res.ok)return log(false,'پاسخ ناموفق سرویس‌دهنده (HTTP '+res.status+')',trigger,res.status,Date.now()-t0);
  let p:{ok:true;rate:number}|{ok:false;error:string};
  if(cfg.format==='tgju-html'){
   const cl=Number(res.headers.get('content-length')||0);if(cl>TGJU_MAX_BYTES)return log(false,'حجم پاسخ tgju بیش از حد مجاز است.',trigger,res.status,Date.now()-t0);
   let html:string;try{html=await res.text()}catch{return log(false,'خواندن پاسخ tgju ناموفق بود.',trigger,res.status,Date.now()-t0)}
   if(html.length>TGJU_MAX_BYTES)return log(false,'حجم پاسخ tgju بیش از حد مجاز است.',trigger,res.status,Date.now()-t0);
   const g=parseTgjuDollarPage(html,new Date(),cfg.maxObsDays);p=g.ok?{ok:true,rate:g.toman}:g;
  }else{
   let json:unknown;try{json=await res.json()}catch{return log(false,'پاسخ سرویس‌دهنده JSON معتبر نیست.',trigger,res.status,Date.now()-t0)}
   p=parseProviderResponse(json,cfg.parse);
  }
  if(!p.ok)return log(false,p.error,trigger,res.status,Date.now()-t0);
  const prev=await db.exchangeRate.findFirst({where:{isManual:false,status:'VALID'},orderBy:{fetchedAt:'desc'}});
  const chk=sanityCheck(p.rate,prev?.rate??null,st.maxJumpPercent);
  const now=new Date();
  if(!chk.ok){const bad=await db.exchangeRate.create({data:{rate:p.rate,source:cfg.name,fetchedAt:now,status:'SUSPICIOUS',reason:chk.reason}});
   await db.exchangeRateLog.create({data:{exchangeRateId:bad.id,previousRate:prev?.rate,newRate:p.rate,source:cfg.name,changedBy:by||trigger,note:'رد شد: '+chk.reason}});
   return log(false,'نرخ دریافتی مشکوک بود و استفاده نشد: '+chk.reason,trigger,res.status,Date.now()-t0,p.rate,'SUSPICIOUS')}
  const row=await db.exchangeRate.create({data:{rate:p.rate,source:cfg.name,fetchedAt:now,status:'VALID'}});
  await db.exchangeRateLog.create({data:{exchangeRateId:row.id,previousRate:prev?.rate,newRate:p.rate,source:cfg.name,changedBy:by||trigger}});
  await db.rateSetting.update({where:{id:'default'},data:{lastSuccessAt:now}});
  return log(true,'نرخ جدید دریافت و ذخیره شد.',trigger,res.status,Date.now()-t0,p.rate,'VALID')
 }catch(e:any){return log(false,'خطای غیرمنتظره: '+String(e?.message||e).slice(0,200),trigger,undefined,Date.now()-t0)}
 finally{running=false}}
async function log(ok:boolean,message:string,trigger:string,httpStatus?:number,durationMs?:number,rate?:number,status?:string):Promise<RefreshResult>{
 try{await db.exchangeRateFetchLog.create({data:{ok,message,httpStatus,durationMs,trigger}})}catch{}
 return{ok,message,rate,status}}
export async function usableRate():Promise<Pick>{
 const st=await getSettings();
 const rows=await db.exchangeRate.findMany({where:{status:{in:['VALID','MANUAL']}},orderBy:{fetchedAt:'desc'},take:50});
 return pickUsableRate(rows as Cand[],new Date(),{staleAfterMinutes:st.staleAfterMinutes,maxAgeMinutes:st.maxAgeMinutes})}
export async function setManualRate(rate:number,reason:string,by:{id:string;username:string},expiresAt?:Date|null){
 const prev=(await usableRate()).usable?.rate??null;
 await db.exchangeRate.updateMany({where:{isManual:true,status:'MANUAL'},data:{status:'SUPERSEDED'}});
 const row=await db.exchangeRate.create({data:{rate,source:'MANUAL:'+by.username,fetchedAt:new Date(),status:'MANUAL',isManual:true,reason,expiresAt:expiresAt??null,createdBy:by.id}});
 await db.exchangeRateLog.create({data:{exchangeRateId:row.id,previousRate:prev,newRate:rate,source:'MANUAL',changedBy:by.username,note:reason}});return row}
export async function clearManualRate(by:{id:string;username:string}){
 const r=await db.exchangeRate.updateMany({where:{isManual:true,status:'MANUAL'},data:{status:'SUPERSEDED'}});
 await db.exchangeRateLog.create({data:{newRate:0,source:'MANUAL',changedBy:by.username,note:'نرخ مدیریتی لغو شد'}});return r.count}
