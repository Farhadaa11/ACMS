import type {MetadataRoute} from 'next';import {db} from '@/lib/db';import {siteBase} from '@/lib/seo';import {isPrivatePath} from '@/lib/seo-core';
export const dynamic='force-dynamic';
// سایت‌مپ خودکار از دیتابیس: صفحات عمومی + موارد تأییدشده‌ی تاریخ؛ صفحات noindex و مسیرهای خصوصی هرگز وارد نمی‌شوند.
export default async function sitemap():Promise<MetadataRoute.Sitemap>{const {url}=await siteBase();
 const seo=await db.seoPage.findMany();const noindex=new Set(seo.filter(s=>s.noindex).map(s=>s.path));
 const items=await db.historyItem.findMany({where:{status:'APPROVED'},select:{slug:true,reviewedAt:true,createdAt:true}});
 const pages=[{path:'/',p:1.0},{path:'/history',p:0.8}].filter(x=>!noindex.has(x.path)&&!isPrivatePath(x.path));
 const alt=(path:string)=>{const s=seo.find(x=>x.path===path);try{const a=JSON.parse(s?.alternates||'[]');return a.length?{languages:Object.fromEntries(a.map((x:any)=>[x.lang,x.url]))}:undefined}catch{return undefined}};
 return[...pages.map(x=>({url:url+(x.path==='/'?'':x.path),changeFrequency:'weekly' as const,priority:x.p,alternates:alt(x.path)})),
  ...items.filter(i=>!noindex.has('/history/'+i.slug)).map(i=>({url:url+'/history/'+i.slug,lastModified:i.reviewedAt||i.createdAt,changeFrequency:'monthly' as const,priority:0.5}))]}
