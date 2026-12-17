import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';import {db} from '@/lib/db';import {audit} from '@/lib/auth';import {requirePerm,forbidden,badInput,tooMany} from '@/lib/guard';import {normalizePath,validateRedirect,isPrivatePath} from '@/lib/seo-core';import {headPublicHttps} from '@/lib/media';import {getPublishedTheme} from '@/lib/theme';import {rateLimitShared} from '@/lib/ratelimit-shared';
export const dynamic='force-dynamic';
export async function GET(){const u=await requirePerm('seo.manage');if(!u)return forbidden();
 const [setting,pages,redirects]=await Promise.all([db.seoSetting.upsert({where:{id:'default'},update:{},create:{id:'default'}}),db.seoPage.findMany({orderBy:{path:'asc'}}),db.redirect.findMany({orderBy:{createdAt:'desc'},take:300})]);
 return NextResponse.json({setting,pages,redirects})}
const alt=z.array(z.object({lang:z.string().regex(/^[a-zA-Z]{2,3}(-[a-zA-Z]{2,4})?$/),url:z.string().url().startsWith('http')})).max(10);
const page=z.object({action:z.literal('savePage'),path:z.string(),title:z.string().max(70),description:z.string().max(200),keywords:z.string().max(200).optional(),canonical:z.string().max(200).optional(),ogTitle:z.string().max(90).optional(),ogDescription:z.string().max(200).optional(),ogMediaId:z.string().max(40).nullable().optional(),twitterCard:z.enum(['summary','summary_large_image']).default('summary_large_image'),noindex:z.boolean().default(false),lang:z.string().regex(/^[a-zA-Z]{2,3}(-[a-zA-Z]{2,4})?$/).default('fa'),alternates:alt.default([]),schemaJson:z.string().max(5000).optional()});
const settingS=z.object({action:z.literal('saveSettings'),siteName:z.string().min(2).max(80),siteUrl:z.string().url().startsWith('http').max(200).or(z.literal('')),defaultLang:z.string().regex(/^[a-zA-Z]{2,3}$/),twitterHandle:z.string().regex(/^@?\w{1,15}$/).or(z.literal('')),robotsExtra:z.string().max(2000)});
export async function POST(req:NextRequest){const u=await requirePerm('seo.manage');if(!u)return forbidden();const b=await req.json().catch(()=>null);
 if(b?.action==='checkLinks'){const rl=await rateLimitShared('seo-check:'+u.id,3,60_000);if(!rl.ok)return tooMany(rl.retryAfter);return checkLinks(req)}
 if(b?.action==='savePage'){const p=page.safeParse(b);if(!p.success)return badInput();const path=normalizePath(p.data.path);if(!path)return badInput('مسیر نامعتبر است.');
  if(p.data.canonical&&!(normalizePath(p.data.canonical)||/^https:\/\//.test(p.data.canonical)))return badInput('Canonical نامعتبر است.');
  if(p.data.schemaJson){try{const j=JSON.parse(p.data.schemaJson);if(typeof j!=='object'||!j||!('@context' in j))throw 0}catch{return badInput('Schema.org باید JSON معتبر با @context باشد.')}}
  if(isPrivatePath(path)&&!p.data.noindex)return badInput('صفحات خصوصی باید noindex باشند و قابل ایندکس‌شدن نیستند.');
  const {action:_a,alternates,...rest}=p.data;const data={...rest,path,alternates:JSON.stringify(alternates),updatedBy:u.username};await db.seoPage.upsert({where:{path},update:data,create:data});await audit(u.id,'SEO_PAGE_SAVED',path);return NextResponse.json({ok:true})}
 if(b?.action==='deletePage'){const path=normalizePath(String(b.path||''));if(!path)return badInput();await db.seoPage.deleteMany({where:{path}});await audit(u.id,'SEO_PAGE_DELETED',path);return NextResponse.json({ok:true})}
 if(b?.action==='saveSettings'){const s=settingS.safeParse(b);if(!s.success)return badInput();const {action:_a,...d}=s.data;await db.seoSetting.upsert({where:{id:'default'},update:{...d,updatedBy:u.username},create:{id:'default',...d,updatedBy:u.username}});await audit(u.id,'SEO_SETTINGS_SAVED');return NextResponse.json({ok:true})}
 if(b?.action==='saveRedirect'){const v=validateRedirect(String(b.fromPath||''),String(b.toPath||''),Number(b.statusCode||301));if(!v.ok)return badInput(v.error);
  // جلوگیری از حلقه: مقصد نباید خودش مبدأ یک ریدایرکت فعال دیگر باشد
  if(v.to.startsWith('/')&&await db.redirect.findFirst({where:{fromPath:v.to,active:true}}))return badInput('مقصد خودش یک ریدایرکت است (احتمال حلقه).');
  const data={fromPath:v.from,toPath:v.to,statusCode:Number(b.statusCode||301),active:true,createdBy:u.username};await db.redirect.upsert({where:{fromPath:v.from},update:data,create:data});await audit(u.id,'REDIRECT_SAVED',v.from+'→'+v.to);return NextResponse.json({ok:true})}
 if(b?.action==='toggleRedirect'||b?.action==='deleteRedirect'){const id=String(b.id||'');if(b.action==='deleteRedirect')await db.redirect.deleteMany({where:{id}});else await db.redirect.update({where:{id},data:{active:!!b.active}});await audit(u.id,'REDIRECT_'+b.action,id);return NextResponse.json({ok:true})}
 return badInput()}
// بررسی لینک‌های خراب: مسیرهای داخلی (منوها، صفحات SEO، مقصد ریدایرکت، موارد تاریخ) + نشانی منبع تصاویر تاریخی (فقط https عمومی).
async function checkLinks(_req:NextRequest){const configured=process.env.APP_URL||(process.env.NODE_ENV==='production'?'':'http://localhost:3000');if(!configured)return NextResponse.json({error:'APP_URL برای بررسی لینک‌های داخلی تنظیم نشده است.'},{status:503});let base:URL;try{base=new URL(configured)}catch{return NextResponse.json({error:'APP_URL معتبر نیست.'},{status:503})}const localDev=process.env.NODE_ENV!=='production'&&['localhost','127.0.0.1','::1'].includes(base.hostname.replace(/^\[|\]$/g,''));const paths=new Set<string>(['/','/history']);
 for(const p of await db.seoPage.findMany({select:{path:true,noindex:true}}))if(!isPrivatePath(p.path))paths.add(p.path);
 for(const n of (await getPublishedTheme()).theme.nav)if(n.href.startsWith('/'))paths.add(n.href);
 for(const r of await db.redirect.findMany({where:{active:true},select:{toPath:true}}))if(r.toPath.startsWith('/'))paths.add(r.toPath);
 for(const i of await db.historyItem.findMany({where:{status:'APPROVED'},select:{slug:true,sourceUrl:true},take:60}))paths.add('/history/'+i.slug);
 const out:{url:string;kind:'internal'|'external';status:number|null;ok:boolean}[]=[];
 for(const p of [...paths].slice(0,60)){try{const target=new URL(p,base).toString();const status=localDev?(await fetch(target,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(8000),headers:{'x-acms-linkcheck':'1'}})).status:await headPublicHttps(target);out.push({url:p,kind:'internal',status,ok:status>=200&&status<400})}catch{out.push({url:p,kind:'internal',status:null,ok:false})}}
 const ext=(await db.historyItem.findMany({where:{status:'APPROVED',sourceUrl:{startsWith:'https://'}},select:{sourceUrl:true},take:25})).map(x=>x.sourceUrl);
 for(const u of ext){try{const status=await headPublicHttps(u);out.push({url:u,kind:'external',status,ok:status>=200&&status<400})}catch{out.push({url:u,kind:'external',status:null,ok:false})}}
 return NextResponse.json({checked:out.length,broken:out.filter(x=>!x.ok),all:out})}
