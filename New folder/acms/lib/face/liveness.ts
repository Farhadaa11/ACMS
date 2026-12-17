// تحلیل نقاط ۶۸‌گانهٔ چهره برای چالش حرکت سر (خالص؛ همان کد در مرورگر برای راهنمایی زنده و در سرور برای بازتحلیل مستقل اجرا می‌شود).
// مختصات روی فریم خام دوربین (بدون آینه) است؛ پیش‌نمایش در UI آینه‌ای نمایش داده می‌شود.
// هیچ‌چیز در این فایل به چشم یا دهانِ باز/بسته وابسته نیست. mouthAspect فقط برای سنجش غیرفعال هم‌زمانی لب و صدا در مرحلهٔ صوتی است.
import type {Step} from './core';
export type Pt={x:number;y:number};
const d=(a:Pt,b:Pt)=>Math.hypot(a.x-b.x,a.y-b.y);
/** موقعیت نوک بینی بین دو لبهٔ فک: ~۰٫۵ روبه‌رو؛ کمتر = چرخش به سمت راست کاربر. */
export const yawRatio=(p:Pt[])=>(p[30].x-p[0].x)/(p[16].x-p[0].x);
/** موقعیت عمودی نوک بینی بین خط چشم‌ها و چانه؛ با بالا بردن سر کم و با خم‌کردن سر زیاد می‌شود. */
export const pitchRatio=(p:Pt[])=>{const ey=(p[36].y+p[39].y+p[42].y+p[45].y)/4,den=p[8].y-ey;return den>1e-6?(p[30].y-ey)/den:NaN};
/** زاویهٔ کج‌شدن خط چشم‌ها (درجه). */
export const rollDeg=(p:Pt[])=>Math.atan2(p[45].y-p[36].y,p[45].x-p[36].x)*180/Math.PI;
/** نسبت باز بودن دهان از نقاط داخلی لب (فقط سنجش غیرفعال هم‌زمانی با صدا). */
export const mouthAspect=(p:Pt[])=>(d(p[61],p[67])+d(p[62],p[66])+d(p[63],p[65]))/(3*d(p[60],p[64]));
/** «روبه‌رو» برای گرفتن بردار چهره. بازه گسترده‌تر شد: زاویهٔ گوشی/عدم تقارن چهره باعث می‌شد عدد ۰٫۵ هرگز دیده نشود و مرحله روی (۰/۳) بماند. */
export const isFrontal=(p:Pt[])=>{const r=yawRatio(p);return r>0.38&&r<0.62};

/** یک فریم نمونه‌برداری‌شده (ثابت‌های ستونی در FRAME_KEYS). t = میلی‌ثانیه از شروع مرحله روی ساعت یکنواخت مرورگر. */
export type Frame={t:number;yaw:number;pitch:number;roll:number;w:number;mar:number;lum:number;sharp:number;diff:number;bg:number;fc:number};
export const FRAME_KEYS=['t','yaw','pitch','roll','w','mar','lum','sharp','diff','bg','fc'] as const;
export const toRow=(f:Frame)=>FRAME_KEYS.map(k=>f[k]);
export function parseFrames(x:unknown,max=700):Frame[]|null{
 if(!Array.isArray(x)||x.length>max)return null;const out:Frame[]=[];let last=-1;
 for(const r of x){if(!Array.isArray(r)||r.length!==FRAME_KEYS.length||!r.every(v=>typeof v==='number'&&Number.isFinite(v)))return null;
  const f={} as any;FRAME_KEYS.forEach((k,i)=>f[k]=r[i]);
  if(f.t<=last||f.t<0||f.t>600_000)return null;last=f.t;out.push(f as Frame)}
 return out}

export const POSE={
 move:{yaw:0.09,pitch:0.05},      // انحراف لازم از وضعیت طبیعی برای «انجام حرکت» (پیش‌تر ۰٫۱۲/۰٫۰۷؛ با تخمین لندمارک روی گوشی‌ها بی‌اندازه سخت بود)
 ret:{yaw:0.04,pitch:0.03,frac:0.4}, // بازگشت: انحراف ≤ max(نوار ثابت، ۴۰٪ قله). رفتن از وسط به سمت مخالف هم «بازگشت» حساب می‌شود.
 hold:2,retHold:2,                // حداقل فریم پیاپی در وضعیت حرکت / بازگشت (روی دستگاه کند ۱)
 baselineFrames:6,baselineSpread:{yaw:0.06,pitch:0.09}, // پراکندگی پس از حذف پرت‌ترین فریم
 minTransition:1,                 // دست‌کم یک فریم میانی بین حالت طبیعی و اوج (قطع ناگهانی/بازپخش پرشی = مشکوک)؛ روی دستگاه خیلی کند (>۳۲۰ms/فریم) صفر
 maxJump:{yaw:0.22,pitch:0.14},   // حداکثر تغییر بین دو فریم متوالی (فقط وقتی فاصلهٔ دو فریم ≤ jumpDtMs؛ برای فریم‌های کند سرعت ملاک است)
 jumpDtMs:300,
 maxVelocity:{yaw:2.5,pitch:2.0}, // واحد نسبت بر ثانیه
 reactionMinMs:150,               // پاسخ سریع‌تر از این به دستور اول هر مرحله = ناممکن برای انسان (گام دوم: حرکت پیوسته از وسط مجاز است)
 reactionMaxMs:12000};
/** مقادیر بالا روی دادهٔ واقعی دوربین‌ها کالیبره نشده‌اند (فقط روی شبیه‌ساز)؛ پیش از استقرار باید با دادهٔ میدانی تنظیم شوند. گزارش نهایی peak هر حرکت را برای همین منظور ذخیره می‌کند. */

const AX:Record<string,{axis:'yaw'|'pitch';sign:1|-1}>={TURN_LEFT:{axis:'yaw',sign:1},TURN_RIGHT:{axis:'yaw',sign:-1},LOOK_UP:{axis:'pitch',sign:-1},LOOK_DOWN:{axis:'pitch',sign:1}};
const med=(v:number[])=>{const s=[...v].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
/** فیلتر میانهٔ ۳نقطه‌ای روی yaw/pitch: یک «پرش» تک‌فریمی آشکارساز (که روی گوشی‌ها شایع است) نه حرکت حساب می‌شود و نه پرش ضدجعل. */
export function smooth(frames:Frame[]):Frame[]{
 if(frames.length<3)return frames;
 return frames.map((f,i)=>i===0||i===frames.length-1?f:{...f,yaw:med([frames[i-1].yaw,f.yaw,frames[i+1].yaw]),pitch:med([frames[i-1].pitch,f.pitch,frames[i+1].pitch])})}
const dtMedian=(fs:Frame[])=>{const d:number[]=[];for(let i=1;i<fs.length;i++)d.push(fs[i].t-fs[i-1].t);return d.length?med(d):0};
/** حداقل فریم میانی لازم؛ وابسته به نرخ فریم دستگاه. */
const needTransition=(dt:number,cfg=POSE)=>dt<=180?cfg.minTransition:0;

export type StepResult={step:Step;ok:boolean;onsetMs?:number;peakMs?:number;returnMs?:number;peak?:number;transition?:number};
export type TraceAnalysis={results:StepResult[];complete:boolean;failed:string|null;pending:{step:Step;phase:'WAIT_MOVE'|'WAIT_RETURN'}|null;baseline?:{yaw:number;pitch:number};
 /** پیشرفت حرکت جاری (۰..۱) برای نمایش در رابط؛ فقط راهنمای کاربر است و در تصمیم سرور نقشی ندارد. */progress?:number};

/** گام‌های حرکت سر را روی دنباله‌ای از فریم‌ها بررسی می‌کند: حرکت واقعی در جهت درست، تدریجی بودن، و بازگشت به وضعیت طبیعی. */
export function analyzeSteps(steps:Step[],frames0:Frame[],prompts:{step:Step;t:number}[]=[],cfg=POSE):TraceAnalysis{
 const out:TraceAnalysis={results:[],complete:false,failed:null,pending:null};
 if(frames0.length<cfg.baselineFrames){out.pending={step:steps[0],phase:'WAIT_MOVE'};return out}
 const frames=smooth(frames0);const dtm=dtMedian(frames);
 const b0=frames.slice(0,cfg.baselineFrames);
 const spread=(k:'yaw'|'pitch')=>{const s=b0.map(f=>f[k]).sort((a,b)=>a-b);return Math.max(s[s.length-2]-s[0],s[s.length-1]-s[1])}; // یک فریم پرت نادیده
 if(spread('yaw')>cfg.baselineSpread.yaw||spread('pitch')>cfg.baselineSpread.pitch){out.failed='NO_NEUTRAL_START';return out}
 let base={yaw:med(b0.map(f=>f.yaw)),pitch:med(b0.map(f=>f.pitch))};out.baseline={...base};
 let cur=cfg.baselineFrames;
 for(let si=0;si<steps.length;si++){const step=steps[si];
  const {axis,sign}=AX[step];const thr=cfg.move[axis];const hold=dtm>280?1:cfg.hold,rhold=dtm>280?1:cfg.retHold;
  const dev=(f:Frame)=>sign*(f[axis]-base[axis]);
  // ۱) آغاز حرکت پایدار در جهت درست
  let run=0,runStart=-1,found=-1,opp=0;
  for(let i=cur;i<frames.length;i++){const v=dev(frames[i]);
   if(-v>=thr){opp++;if(opp>=Math.max(2,hold)){out.failed='WRONG_DIRECTION';return out}}else opp=0;   // جهت مخالف (دست‌کم دو فریم پیاپی)
   if(v>=thr){if(runStart<0)runStart=i;if(i-runStart+1>=hold){found=i;break}}else runStart=-1}
  if(found<0){out.pending={step,phase:'WAIT_MOVE'};const last=frames[frames.length-1];out.progress=Math.max(0,Math.min(1,dev(last)/thr));return out}
  // آغاز حرکت هرگز پیش از نمایش دستور حساب نمی‌شود (نویز لندمارک پیش از دستور نباید «واکنش فوق‌سریع» بسازد).
  const pr0=prompts.find(p=>p.step===step);const firstAfter=pr0?frames.findIndex(f=>f.t>=pr0.t):-1;const lo=Math.min(runStart,Math.max(cur,firstAfter<0?cur:firstAfter));
  let onset=runStart;while(onset>lo&&dev(frames[onset-1])>=0.3*thr)onset--;
  const transition=runStart-onset; // فریم‌های میانی بین حالت طبیعی و رسیدن به آستانه
  // ۲) اوج و بازگشت (نسبی به قله: «برگشتن» یعنی دست‌کم ۶۰٪ راه را برگشته)
  let peak=0,peakIdx=runStart,retIdx=-1,rr=0;
  for(let i=runStart;i<frames.length;i++){const v=dev(frames[i]);if(v>peak){peak=v;peakIdx=i}
   if(i>peakIdx&&v<=Math.max(cfg.ret[axis],cfg.ret.frac*peak)){rr++;if(rr>=rhold){retIdx=i-rhold+1;break}}else rr=0}
  if(retIdx<0){out.pending={step,phase:'WAIT_RETURN'};out.progress=1;return out}
  const res:StepResult={step,ok:true,onsetMs:frames[onset].t,peakMs:frames[peakIdx].t,returnMs:frames[retIdx].t,peak,transition};
  const pr=prompts.find(p=>p.step===step);
  if(pr){const lat=res.onsetMs!-pr.t;
   const latRun=frames[runStart].t-pr.t; // زمان رسیدن به آستانه (نه شروع محو حرکت)
   if(si===0&&latRun<cfg.reactionMinMs){res.ok=false;out.results.push(res);out.failed='TOO_FAST_REACTION';return out}
   if(lat>cfg.reactionMaxMs){res.ok=false;out.results.push(res);out.failed='TOO_SLOW';return out}}
  if(transition<needTransition(dtm,cfg)){res.ok=false;out.results.push(res);out.failed='ABRUPT_MOTION';return out}
  out.results.push(res);cur=retIdx+rhold;
  // حالت «عادی» تازه برای گام بعد: میانهٔ چند فریم پس از بازگشت (کاربر دقیقاً به نقطهٔ اول برنمی‌گردد)
  const settle=frames.slice(retIdx,Math.min(frames.length,retIdx+4));
  if(settle.length>=2&&Math.abs(med(settle.map(f=>f[axis]))-base[axis])<=Math.max(cfg.ret[axis],cfg.ret.frac*peak))base={...base,[axis]:med(settle.map(f=>f[axis]))}}
 out.complete=true;return out}

/** پیوستگی زمانی و حرکتی دنبالهٔ فریم‌ها: پرش، سرعت غیرطبیعی و وقفه. پرت‌های تک‌فریمی پیش‌تر با فیلتر میانه حذف می‌شوند. */
export function continuity(frames0:Frame[],cfg=POSE){
 const frames=smooth(frames0);
 let teleports=0,fast=0,gaps=0,maxVel=0;const dts:number[]=[];
 for(let i=1;i<frames.length;i++){const a=frames[i-1],b=frames[i],dt=b.t-a.t;dts.push(dt);
  if(dt>1500){gaps++;continue}
  const dy=Math.abs(b.yaw-a.yaw),dp=Math.abs(b.pitch-a.pitch);
  if(dt<=cfg.jumpDtMs&&(dy>cfg.maxJump.yaw||dp>cfg.maxJump.pitch))teleports++;
  const v=Math.max(dy/cfg.maxVelocity.yaw,dp/cfg.maxVelocity.pitch)/(dt/1000);maxVel=Math.max(maxVel,v);if(v>1)fast++}
 return{teleports,fast,gaps,maxVel,dtMedian:dts.length?med(dts):0,n:frames.length}}
