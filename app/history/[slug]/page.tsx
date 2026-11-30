import Link from 'next/link';import {notFound} from 'next/navigation';import type {Metadata} from 'next';import {db} from '@/lib/db';import {pageMetadata,siteBase} from '@/lib/seo';import {breadcrumbLd,safeJsonLd} from '@/lib/seo-core';import {mediaUrl} from '@/lib/media';
export const dynamic='force-dynamic';
const get=(slug:string)=>/^h-[a-f0-9]{10}$/.test(slug)?db.historyItem.findFirst({where:{slug,status:'APPROVED'},include:{period:true}}):Promise.resolve(null);
export async function generateMetadata({params}:{params:Promise<{slug:string}>}):Promise<Metadata>{const {slug}=await params;const i=await get(slug);if(!i)return{title:'یافت نشد',robots:{index:false}};
 const m=await pageMetadata('/history/'+i.slug,{title:i.title+' | تاریخ افغانستان',description:(i.description||i.title).slice(0,160)});
 if(i.mediaId&&!(m.openGraph as any)?.images)(m as any).openGraph={...(m.openGraph as any),images:[{url:mediaUrl(i.mediaId)!,alt:i.altText}]};return m}
export default async function Item({params}:{params:Promise<{slug:string}>}){const {slug}=await params;const i=await get(slug);if(!i)notFound();const {url}=await siteBase();
 const ld:any[]=[breadcrumbLd(url,[{name:'خانه',path:'/'},{name:'تاریخ افغانستان',path:'/history'},{name:i.title,path:'/history/'+i.slug}])];
 if(i.mediaId)ld.push({'@context':'https://schema.org','@type':'ImageObject',name:i.title,description:i.description||i.title,contentUrl:url+mediaUrl(i.mediaId),creditText:i.attribution||i.creator,creator:i.creator?{'@type':'Person',name:i.creator}:undefined,license:i.licenseUrl||undefined,acquireLicensePage:i.sourceUrl||undefined});
 return <main dir="rtl" className="histPage"><script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(ld)}}/>
 <div className="container itemPage"><nav aria-label="مسیر صفحه" className="crumbs"><Link href="/">خانه</Link> ‹ <Link href="/history">تاریخ افغانستان</Link> ‹ <span>{i.title}</span></nav>
 <h1>{i.title}</h1><p className="meta">{[i.approxDate,i.period?.title].filter(Boolean).join(' · ')}</p>
 {i.mediaId&&<figure><img src={mediaUrl(i.mediaId)!} alt={i.altText||i.title} style={{maxWidth:'100%',height:'auto',borderRadius:12}}/><figcaption className="credit"><b>منبع:</b> {i.sourceUrl?<a href={i.sourceUrl} rel="noopener nofollow" target="_blank">{i.sourceName||i.sourceUrl}</a>:i.sourceName}{i.creator&&<> · <b>پدیدآورنده:</b> {i.creator}</>}{i.license&&<> · <b>مجوز:</b> {i.licenseUrl?<a href={i.licenseUrl} rel="noopener nofollow" target="_blank">{i.license}</a>:i.license}</>}{i.attribution&&<div className="attr">{i.attribution}</div>}</figcaption></figure>}
 {i.description&&<p className="descr">{i.description}</p>}</div></main>}
