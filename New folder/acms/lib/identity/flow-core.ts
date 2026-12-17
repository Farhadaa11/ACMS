import {euclid,validDescriptor} from '../face/core';
/**
 * ترتیب مراحل تأیید هویت (منطق خالص؛ UI و سرور هر دو از همین استفاده می‌کنند).
 *  تبعهٔ افغانستان: ۱) عکس ۳×۴ ← ۲) مدرک (پاسپورت / تذکره / کارت آمایش) ← ۳) چهرهٔ زنده
 *  غیرافغان (ویزا):  ۱) پاسپورت (عکس چهرهٔ پاسپورت مرجع می‌شود) ← ۲) چهرهٔ زنده
 */
export type Track='AFGHAN'|'NON_AFGHAN';
export type FlowStep='PHOTO'|'DOCUMENT'|'FACE';
export const stepsFor=(track:Track|null|undefined):FlowStep[]=>track==='AFGHAN'?['PHOTO','DOCUMENT','FACE']:track==='NON_AFGHAN'?['DOCUMENT','FACE']:[];
export const docTypesFor=(track:Track|null|undefined):string[]=>track==='AFGHAN'?['TAZKIRA','PASSPORT','AMAYESH']:track==='NON_AFGHAN'?['PASSPORT']:[];
/** مرجع چهره: افغان = عکس ۳×۴ جدا؛ غیرافغان = چهرهٔ برش‌خوردهٔ همان پاسپورت. */
export const referenceFrom=(track:Track):'PHOTO'|'DOCUMENT'=>track==='AFGHAN'?'PHOTO':'DOCUMENT';
export function nextStep(track:Track|null|undefined,done:FlowStep[]):FlowStep|null{return stepsFor(track).find(s=>!done.includes(s))??null}

/** تطبیق چهرهٔ روی مدرک با عکس ۳×۴. عکس مدرک کوچک و ممکن است قدیمی باشد، پس آستانه از تطبیق زنده شل‌تر است. */
export const DOC_MATCH={accept:0.55,reject:0.72} as const;
export type DocFace={decision:'MATCH'|'REVIEW'|'MISMATCH'|'INVALID';distance?:number};
export function docFaceDecision(photo:unknown,doc:unknown,o:{accept:number;reject:number}=DOC_MATCH):DocFace{
 if(!validDescriptor(photo)||!validDescriptor(doc))return{decision:'INVALID'};
 const d=euclid(photo,doc);
 if(!Number.isFinite(d))return{decision:'INVALID'};
 if(d<=o.accept)return{decision:'MATCH',distance:d};
 if(d<=o.reject)return{decision:'REVIEW',distance:d};
 return{decision:'MISMATCH',distance:d}}

/** کیفیت اسکن از روی پیکسل‌های خاکستری (Uint8 0..255). */
export function laplacianVariance(g:ArrayLike<number>,w:number,h:number):number{
 if(w<3||h<3)return 0;let n=0,s=0,s2=0;
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;const v=4*g[i]-g[i-1]-g[i+1]-g[i-w]-g[i+w];n++;s+=v;s2+=v*v}
 const m=s/n;return s2/n-m*m}
export function brightnessStats(g:ArrayLike<number>){let s=0,hi=0;const n=g.length||1;for(let i=0;i<g.length;i++){s+=g[i];if(g[i]>=250)hi++}return{mean:s/n,glare:hi/n}}
export const SCAN_LIMITS={minSide:700,blurMin:60,meanMin:60,meanMax:215,glareMax:0.04} as const;
export type ScanIssue='TOO_SMALL'|'BLURRY'|'DARK'|'BRIGHT'|'GLARE';
export function scanIssues(m:{w:number;h:number;lap:number;mean:number;glare:number},L=SCAN_LIMITS):ScanIssue[]{
 const r:ScanIssue[]=[];if(Math.max(m.w,m.h)<L.minSide)r.push('TOO_SMALL');if(m.lap<L.blurMin)r.push('BLURRY');
 if(m.mean<L.meanMin)r.push('DARK');else if(m.mean>L.meanMax)r.push('BRIGHT');if(m.glare>L.glareMax)r.push('GLARE');return r}
export const SCAN_MESSAGES_FA:Record<ScanIssue,string>={TOO_SMALL:'وضوح تصویر کم است؛ نزدیک‌تر یا با کیفیت بالاتر بگیرید.',BLURRY:'تصویر تار است؛ گوشی را ثابت نگه دارید و دوباره بگیرید.',DARK:'تصویر تاریک است؛ نور بیشتری بدهید.',BRIGHT:'تصویر بیش‌ازحد روشن است.',GLARE:'انعکاس نور روی مدرک دیده می‌شود؛ زاویه را کمی عوض کنید.'};
