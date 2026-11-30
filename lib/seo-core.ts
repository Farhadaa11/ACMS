export const PRIVATE_PREFIXES=['/dashboard','/account','/documents','/super','/pay','/api','/login','/register','/signup'];
export const isPrivatePath=(p:string)=>PRIVATE_PREFIXES.some(x=>p===x||p.startsWith(x+'/'));
export function normalizePath(p:string):string|null{
 if(typeof p!=='string')return null;let s=p.trim();if(!s.startsWith('/')||s.length>200)return null;
 if(/[?#\s\\]/.test(s)||s.includes('//')||s.includes('..')||!/^[A-Za-z0-9\/_\-%.~]*$/.test(s))return null;
 if(s.length>1&&s.endsWith('/'))s=s.slice(0,-1);return s}
export function validateRedirect(from:string,to:string,code:number):{ok:true;from:string;to:string}|{ok:false;error:string}{
 const f=normalizePath(from);if(!f)return{ok:false,error:'مسیر مبدأ نامعتبر است.'};if(isPrivatePath(f)||f==='/')return{ok:false,error:'ریدایرکت از این مسیر مجاز نیست.'};
 if(![301,302,307,308].includes(code))return{ok:false,error:'کد وضعیت نامعتبر است.'};
 let t:string|null=null;if(/^https:\/\//.test(to)){try{const u=new URL(to);if(!u.hostname.includes('.')||u.username||u.password)throw 0;t=u.toString()}catch{return{ok:false,error:'نشانی مقصد نامعتبر است.'}}}else t=normalizePath(to);
 if(!t)return{ok:false,error:'مسیر مقصد نامعتبر است.'};if(t===f)return{ok:false,error:'مبدأ و مقصد یکسان است.'};return{ok:true,from:f,to:t}}
const ALLOWED=/^(Disallow|Allow):\s*\/[A-Za-z0-9\/_\-%.*$]*$|^Crawl-delay:\s*\d{1,3}$/i;
export function buildRobots(siteUrl:string,extra:string):string{
 const lines=['User-agent: *','Allow: /',...PRIVATE_PREFIXES.map(p=>'Disallow: '+p+'/'),...PRIVATE_PREFIXES.map(p=>'Disallow: '+p)];
 for(const raw of extra.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,50)){
  if(!ALLOWED.test(raw))continue;const m=/^Allow:\s*(\S+)/i.exec(raw);if(m&&isPrivatePath(m[1]))continue; // Allow برای مسیرهای خصوصی نادیده گرفته می‌شود
  lines.push(raw)}
 lines.push('','Sitemap: '+siteUrl.replace(/\/$/,'')+'/sitemap.xml');return lines.join('\n')+'\n'}
export const breadcrumbLd=(base:string,items:{name:string;path:string}[])=>({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:items.map((x,i)=>({'@type':'ListItem',position:i+1,name:x.name,item:base.replace(/\/$/,'')+x.path}))});
export const orgLd=(base:string,name:string)=>({'@context':'https://schema.org','@type':'GovernmentOffice',name,url:base});
/** JSON-LD را برای قرار دادن داخل <script> امن می‌کند (جلوگیری از بستن تگ). */
export const safeJsonLd=(o:unknown)=>JSON.stringify(o).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
