import type {Metadata} from 'next';import {db} from './db';import {mediaUrl} from './media';
export async function siteBase(){const s=await db.seoSetting.findUnique({where:{id:'default'}}).catch(()=>null);return{url:(s?.siteUrl||process.env.APP_URL||'http://localhost:3000').replace(/\/$/,''),setting:s}}
/** متادیتای هر صفحه از جدول SeoPage (در صورت نبود، مقادیر پیش‌فرض صفحه). از Metadata API نکست استفاده می‌کند. */
export async function pageMetadata(path:string,fb:{title:string;description:string}):Promise<Metadata>{
 const {url,setting}=await siteBase();const p=await db.seoPage.findUnique({where:{path}}).catch(()=>null);
 const title=p?.title||fb.title,desc=p?.description||fb.description;let alts:{lang:string;url:string}[]=[];try{alts=JSON.parse(p?.alternates||'[]')}catch{}
 const img=mediaUrl(p?.ogMediaId||setting?.defaultOgMediaId);
 return{metadataBase:new URL(url),title,description:desc,keywords:p?.keywords||undefined,
  alternates:{canonical:p?.canonical||path,languages:Object.fromEntries(alts.filter(a=>/^[a-zA-Z-]{2,10}$/.test(a.lang)&&/^https?:\/\//.test(a.url)).map(a=>[a.lang,a.url]))},
  openGraph:{title:p?.ogTitle||title,description:p?.ogDescription||desc,url:path,siteName:setting?.siteName||'ACMS',locale:(p?.lang||setting?.defaultLang||'fa')==='fa'?'fa_IR':p?.lang||'fa',type:'website',images:img?[{url:img}]:undefined},
  twitter:{card:(p?.twitterCard as any)||'summary_large_image',title:p?.ogTitle||title,description:p?.ogDescription||desc,site:setting?.twitterHandle||undefined,images:img?[img]:undefined},
  robots:p?.noindex?{index:false,follow:false}:{index:true,follow:true}}}
