// گالری الگوهای تطبیقی (خالص و قابل آزمون). چرا؟ چهرهٔ افراد با ریش، وزن، سن و نور عوض می‌شود و عکس ۳×۴ ثابت است.
// الگوی اصلی (عکس ۳×۴) هرگز عوض نمی‌شود؛ پس از ورودهای «کاملاً مطمئن» حداکثر ۳ نمونهٔ تازه کنارش نگه می‌داریم.
// ضدمسموم‌سازی: نمونه فقط وقتی اضافه می‌شود که (۱) ورود ACCEPT با ریسک کم بوده، (۲) فاصله‌اش تا الگوی اصلی ≤ driftCap،
// (۳) از آخرین به‌روزرسانی حداقل minGapMs گذشته باشد. بنابراین حتی با به‌روزرسانی‌های پیاپی، گالری هرگز از عکس اصلی دور نمی‌شود.
import {euclid,validDescriptor} from './core';
export type GalleryEntry={d:number[];at:string};
export const GALLERY={max:3,driftCap:0.55,dupDist:0.12,minGapMs:12*3600_000,maxRisk:0.2};
export type GalleryPlan={action:'SKIP'|'ADD'|'REFRESH'|'REPLACE';gallery:GalleryEntry[];reason:string};
export function parseGallery(raw:unknown):GalleryEntry[]{
 if(!Array.isArray(raw))return[];
 return raw.filter((e:any)=>e&&typeof e.at==='string'&&Number.isFinite(Date.parse(e.at))&&validDescriptor(e.d)).slice(0,GALLERY.max).map((e:any)=>({d:e.d as number[],at:e.at as string}))}
export function planUpdate(anchor:unknown,gallery:GalleryEntry[],cand:unknown,now:number,o:Partial<typeof GALLERY>={}):GalleryPlan{
 const c={...GALLERY,...o};const skip=(reason:string):GalleryPlan=>({action:'SKIP',gallery,reason});
 if(!validDescriptor(anchor)||!validDescriptor(cand))return skip('INVALID');
 if(euclid(anchor,cand)>c.driftCap)return skip('DRIFT_CAP');
 const newest=gallery.reduce((m,e)=>Math.max(m,Date.parse(e.at)),0);
 if(now-newest<c.minGapMs)return skip('TOO_SOON');
 const dAnchor=euclid(anchor,cand);
 let nearIdx=-1,nearD=Infinity;gallery.forEach((e,i)=>{const d=euclid(e.d,cand);if(d<nearD){nearD=d;nearIdx=i}});
 const entry:GalleryEntry={d:cand,at:new Date(now).toISOString()};
 if(nearIdx>=0&&nearD<c.dupDist){const g=[...gallery];g[nearIdx]=entry;return{action:'REFRESH',gallery:g,reason:'TRACK_SLOW_CHANGE'}}
 if(dAnchor<c.dupDist&&gallery.length===0)return skip('REDUNDANT'); // شبیه عکس اصلی است؛ چیزی اضافه نمی‌کند
 if(gallery.length<c.max)return{action:'ADD',gallery:[...gallery,entry],reason:'NEW_APPEARANCE'};
 const oldest=gallery.reduce((mi,e,i,a)=>Date.parse(e.at)<Date.parse(a[mi].at)?i:mi,0);const g=[...gallery];g[oldest]=entry;
 return{action:'REPLACE',gallery:g,reason:'ROTATE_OLDEST'}}
