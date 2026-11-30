import {NextRequest,NextResponse} from 'next/server';import {originAllowed,cronExempt} from './lib/csrf-core';import {securityHeaders} from './lib/security-headers-core';import {makeNonce,cspHeaders} from './lib/csp-core';import {internalBaseUrl} from './lib/internal-url-core';
// مسیرهایی که هرگز نباید ایندکس شوند (اطلاعات هویتی، پرونده‌ها، پنل‌ها).
const PRIVATE=['/dashboard','/exchange','/account','/visa','/documents','/super','/messenger','/portal','/pay','/change-password','/api','/login','/register','/signup'];
const isPrivate=(p:string)=>PRIVATE.some(x=>p===x||p.startsWith(x+'/'));
const cache=new Map<string,{to:string|null;code:number;exp:number}>();
export async function middleware(req:NextRequest){
 const {pathname}=req.nextUrl;
 // دفاع در عمق CSRF: درخواست‌های تغییردهندهٔ API با Origin بیگانه یا Sec-Fetch-Site=cross-site رد می‌شوند (cron با Bearer معاف است).
 if(pathname.startsWith('/api/')&&!cronExempt(pathname,req.headers.get('authorization'))){let appHost:string|null=null;try{appHost=process.env.APP_URL?new URL(process.env.APP_URL).host:null}catch{}
  if(!originAllowed({method:req.method,origin:req.headers.get('origin'),secFetchSite:req.headers.get('sec-fetch-site'),hosts:[req.headers.get('host'),req.headers.get('x-forwarded-host'),appHost]}))return NextResponse.json({error:'درخواست از مبدأ نامعتبر رد شد.'},{status:403})}
 // ریدایرکت‌های مدیریت‌شده از دیتابیس (کش ۶۰ ثانیه‌ای؛ فقط GET، فقط مسیرهای عمومی بدون پسوند فایل)
 if(req.method==='GET'&&!isPrivate(pathname)&&!pathname.startsWith('/_next')&&!/\.[a-z0-9]{2,5}$/i.test(pathname)&&!req.headers.get('x-acms-redirect-check')){
  let c=cache.get(pathname);
  if(!c||c.exp<Date.now()){c={to:null,code:301,exp:Date.now()+60_000};
   try{const r=await fetch(new URL('/api/seo/redirect?path='+encodeURIComponent(pathname),internalBaseUrl({ACMS_INTERNAL_URL:process.env.ACMS_INTERNAL_URL,APP_URL:process.env.APP_URL},req.url)),{headers:{'x-acms-redirect-check':'1'},signal:AbortSignal.timeout(1500)});if(r.ok){const j=await r.json();if(j.to)c={to:j.to,code:j.code||301,exp:Date.now()+60_000}}}catch{}
   if(cache.size>500)cache.clear();cache.set(pathname,c)}
  if(c.to)return NextResponse.redirect(c.to.startsWith('http')?c.to:new URL(c.to,req.url),c.code as 301)}
 const csp=cspHeaders({nonce:makeNonce(),production:process.env.NODE_ENV==='production',preview:req.nextUrl.searchParams.get('__preview')==='1',enforce:process.env.CSP_ENFORCE==='1'});
 const rh=new Headers(req.headers);rh.set('x-pathname',pathname);for(const [k,v] of Object.entries(csp.request))rh.set(k,v);if(req.nextUrl.searchParams.get('__preview')==='1')rh.set('x-acms-preview','1');else rh.delete('x-acms-preview');
 const pv=req.nextUrl.searchParams.get('__preview')==='1';
 const res=NextResponse.next({request:{headers:rh}});
 const privatePath=isPrivate(pathname)||pathname.startsWith('/api/');
 for(const [k,v] of Object.entries(securityHeaders({production:process.env.NODE_ENV==='production',preview:pv,privatePath})))res.headers.set(k,v);
 // Stage 25: CSP مبتنی بر nonce؛ بدون unsafe-eval در production. پیش‌فرض Report-Only و با CSP_ENFORCE=1 اجباری (جزئیات: docs/STAGE-25-SECURITY-REMEDIATION_FA.md).
 for(const [k,v] of Object.entries(csp.enforced))res.headers.set(k,v);
 if(isPrivate(pathname))res.headers.set('X-Robots-Tag','noindex, nofollow, noarchive, nosnippet');
 return res}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico).*)']};
