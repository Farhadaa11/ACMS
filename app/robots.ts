import type {MetadataRoute} from 'next';import {buildRobots} from '@/lib/seo-core';import {siteBase} from '@/lib/seo';
export const dynamic='force-dynamic';
// Next robots.ts قالب ساختاریافته می‌خواهد؛ برای پشتیبانی از خطوط سفارشی، متن را به همان ساختار تبدیل می‌کنیم.
export default async function robots():Promise<MetadataRoute.Robots>{const {url,setting}=await siteBase();const txt=buildRobots(url,setting?.robotsExtra||'');
 const allow:string[]=[],disallow:string[]=[];let delay:number|undefined;
 for(const l of txt.split('\n')){const m=/^(Allow|Disallow):\s*(\S+)/i.exec(l);if(m)(m[1].toLowerCase()==='allow'?allow:disallow).push(m[2]);const c=/^Crawl-delay:\s*(\d+)/i.exec(l);if(c)delay=Number(c[1])}
 return{rules:[{userAgent:'*',allow,disallow,...(delay?{crawlDelay:delay}:{})}],sitemap:url+'/sitemap.xml'}}
