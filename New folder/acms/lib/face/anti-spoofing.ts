// AntiSpoofingEngine (خالص). مجموعه‌ای از «نشانه‌یاب‌ها» روی شواهد؛ نه یک آشکارساز قطعی.
// hard=true: ناسازگاری ساختاری/زمانی که اثبات نبودنِ چالش زنده است ← REJECT.
// hard=false: نشانهٔ مشکوک (heuristic) ← امتیاز ریسک؛ در حد کافی ← ارجاع به بررسی انسانی (REVIEW)، نه رد قطعی.
import {continuity,POSE,type Frame} from './liveness';
export type Status='pass'|'warn'|'fail';
export type Check={id:string;status:Status;hard:boolean;weight:number;detail?:string};
const ck=(id:string,status:Status,hard:boolean,weight:number,detail?:string):Check=>({id,status,hard,weight,detail});
const med=(v:number[])=>{if(!v.length)return 0;const s=[...v].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};

export const SPOOF={
 dupDiff:0.03,         // میانگین اختلاف مطلق دو فریم متوالی (۰–۲۵۵ روی تصویر ۶۴×۴۸) کمتر از این = فریم تکراری
 dupRunHard:6,         // حداقل فریم تکراریِ پیاپی برای «فریز/بازپخش ایستا»
 dupRatioWarn:0.2,
 noiseWarn:0.06,       // میانهٔ نویز سنسور (diff) پایین‌تر از این = تصویر «بیش از حد تمیز» (تزریق مجازی/تصویر ثابت)
 couplingWarn:0.7,     // نسبت حرکت پس‌زمینه به حرکت چهره هنگام چرخش
 rollStdWarn:6,        // انحراف معیار roll (درجه) = لرزش دست (عکس/صفحه در دست)
 minFps:2.5,maxFps:40,
 syncCorrWarn:0.3,minMarRange:0.04,
 hfWarn:0.02,          // نسبت انرژی ۴–۸kHz پایین‌تر = صدای باند‌محدود (بلندگوی کوچک)
 reviewAt:0.5};

export type FrameMetrics={n:number;dupRatio:number;dupRun:number;noise:number;coupling:number;rollStd:number;teleports:number;fast:number;gaps:number;dtMedian:number};
export function frameMetrics(frames:Frame[]):FrameMetrics{
 const c=continuity(frames);let run=0,dupRun=0,dups=0;
 for(const f of frames){if(f.diff<SPOOF.dupDiff){run++;dups++;dupRun=Math.max(dupRun,run)}else run=0}
 const still=frames.filter(f=>f.fc<=med(frames.map(x=>x.fc))).map(f=>f.diff);
 const moving=frames.filter(f=>f.fc>med(frames.map(x=>x.fc)));
 const coupling=moving.length>=4?med(moving.map(f=>f.bg))/Math.max(1e-6,med(moving.map(f=>f.fc))):0;
 const rm=frames.reduce((s,f)=>s+f.roll,0)/Math.max(1,frames.length),rollStd=Math.sqrt(frames.reduce((s,f)=>s+(f.roll-rm)**2,0)/Math.max(1,frames.length));
 return{n:frames.length,dupRatio:dups/Math.max(1,frames.length),dupRun,noise:med(still),coupling,rollStd,teleports:c.teleports,fast:c.fast,gaps:c.gaps,dtMedian:c.dtMedian}}

/** نشانه‌های تصویر/ویدئو روی فریم‌های همهٔ مراحل (هر مرحله جداگانه سنجیده و بدترین حالت نگه داشته می‌شود). */
export function analyzeFrames(stages:Record<string,Frame[]>):Check[]{
 const ms=Object.values(stages).filter(f=>f.length>=4).map(frameMetrics);const out:Check[]=[];
 if(!ms.length)return[ck('FRAMES_PRESENT','fail',true,1,'no frames')];
 const mx=(k:keyof FrameMetrics)=>Math.max(...ms.map(m=>m[k]));const mn=(k:keyof FrameMetrics)=>Math.min(...ms.map(m=>m[k]));
 const fps=1000/Math.max(1,mx('dtMedian'));
 out.push(fps<SPOOF.minFps||fps>SPOOF.maxFps?ck('FRAME_RATE','warn',false,0.2,fps.toFixed(1)):ck('FRAME_RATE','pass',false,0.2));
 out.push(mx('gaps')>0?ck('FRAME_GAPS','warn',false,0.2,String(mx('gaps'))):ck('FRAME_GAPS','pass',false,0.2));
 out.push(mx('dupRun')>=SPOOF.dupRunHard?ck('FROZEN_FRAMES','fail',true,1,'run='+mx('dupRun'))
  :mx('dupRatio')>SPOOF.dupRatioWarn?ck('DUPLICATE_FRAMES','warn',false,0.4,mx('dupRatio').toFixed(2)):ck('DUPLICATE_FRAMES','pass',false,0.4));
 out.push(mn('noise')<SPOOF.noiseWarn?ck('SENSOR_NOISE_TOO_CLEAN','warn',false,0.3,mn('noise').toFixed(3)):ck('SENSOR_NOISE_TOO_CLEAN','pass',false,0.3));
 const tp=ms.reduce((s,m)=>s+m.teleports,0),fa=ms.reduce((s,m)=>s+m.fast,0);
 out.push(tp>=2||fa>=3?ck('MOTION_DISCONTINUITY','fail',true,1,`jumps=${tp} fast=${fa}`):tp+fa>0?ck('MOTION_DISCONTINUITY','warn',false,0.3,`jumps=${tp} fast=${fa}`):ck('MOTION_DISCONTINUITY','pass',false,0.3));
 out.push(mx('coupling')>SPOOF.couplingWarn?ck('SCENE_MOVES_WITH_FACE','warn',false,0.35,mx('coupling').toFixed(2)):ck('SCENE_MOVES_WITH_FACE','pass',false,0.35));
 out.push(mx('rollStd')>SPOOF.rollStdWarn?ck('HAND_HELD_JITTER','warn',false,0.25,mx('rollStd').toFixed(1)):ck('HAND_HELD_JITTER','pass',false,0.25));
 return out}

const VIRTUAL=/(virtual|obs|manycam|xsplit|snap\s?camera|droidcam|iriun|epoccam|ndi|camo|splitcam|vcam|mmhmm|streamlabs|e2esoft|youcam|fake|screen\s?capture)/i;
export type CameraInfo={label?:string;width?:number;height?:number;frameRate?:number;webdriver?:boolean;deviceKind?:string};
export function parseCamera(x:unknown):CameraInfo{
 const o=(x&&typeof x==='object'?x:{}) as any;const s=(v:unknown,n=120)=>typeof v==='string'?v.slice(0,n):undefined,nn=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:undefined;
 return{label:s(o.label),width:nn(o.width),height:nn(o.height),frameRate:nn(o.frameRate),webdriver:o.webdriver===true,deviceKind:s(o.deviceKind,20)}}
/** نشانه‌های دوربین مجازی/تزریق. فقط سرنخ ضعیف‌اند: مهاجم می‌تواند نام دستگاه را عوض کند. */
export function analyzeCamera(c:CameraInfo):Check[]{
 const out:Check[]=[];
 out.push(c.label&&VIRTUAL.test(c.label)?ck('VIRTUAL_CAMERA_LABEL','warn',false,0.5,c.label):ck('VIRTUAL_CAMERA_LABEL','pass',false,0.5));
 out.push(c.webdriver?ck('AUTOMATED_BROWSER','warn',false,0.5):ck('AUTOMATED_BROWSER','pass',false,0.5));
 out.push(c.frameRate!==undefined&&(c.frameRate<5||c.frameRate>120)?ck('CAMERA_SETTINGS','warn',false,0.2,String(c.frameRate)):ck('CAMERA_SETTINGS','pass',false,0.2));
 return out}

export type Outcome='ACCEPT'|'REVIEW'|'REJECT';
export function fuse(checks:Check[]):{outcome:Outcome;risk:number;hardFails:string[];warnings:string[]}{
 const hardFails=checks.filter(c=>c.hard&&c.status==='fail').map(c=>c.id);
 const warns=checks.filter(c=>!c.hard&&c.status!=='pass');const risk=Math.min(1,warns.reduce((s,c)=>s+c.weight*(c.status==='fail'?1.5:1),0));
 const outcome:Outcome=hardFails.length?'REJECT':risk>=SPOOF.reviewAt?'REVIEW':'ACCEPT';
 return{outcome,risk,hardFails,warnings:warns.map(c=>c.id)}}
export {POSE};
