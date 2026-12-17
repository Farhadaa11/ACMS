// هستهٔ خالص تشخیص چهره: بدون مرورگر، بدون دیتابیس. تصمیم‌گیری تطابق و ساخت چالش.
// قانون محصول: هیچ گامی به باز/بسته‌شدن چشم یا دهان وابسته نیست؛ فقط حرکت سر (بدون ضبط صدا).
export const DESC_LEN=128; // اندازهٔ بردار ویژگی faceRecognitionNet در face-api

/** گام‌های چالش. ترتیب نمایش در هر نشست تصادفی است، اما ساختار مراحل ثابت است: چپ/راست ← بالا/پایین. */
export const STEPS=['TURN_LEFT','TURN_RIGHT','LOOK_UP','LOOK_DOWN'] as const;
export type Step=typeof STEPS[number];
export const YAW_STEPS:readonly Step[]=['TURN_LEFT','TURN_RIGHT'];
export const PITCH_STEPS:readonly Step[]=['LOOK_UP','LOOK_DOWN'];
export const STEP_TEXT_FA:Record<Step,string>={
 TURN_LEFT:'سر را آرام به سمت چپ خود بچرخانید',
 TURN_RIGHT:'سر را آرام به سمت راست خود بچرخانید',
 LOOK_UP:'به‌طور طبیعی به بالا نگاه کنید و سر را کمی بالا ببرید',
 LOOK_DOWN:'سر را آرام به پایین خم کنید'};
export const isStep=(x:unknown):x is Step=>typeof x==='string'&&(STEPS as readonly string[]).includes(x);

/** برنامهٔ یک نشست: [دو گام چرخش افقی، دو گام عمودی] با ترتیب جهت‌ها تصادفی. voiceCode فقط برای سازگاری با ستون دیتابیس/API باقی مانده و همیشه خالی است. */
export type PlanSpec={steps:Step[];voiceCode:string};
export function buildPlan(rnd:()=>number=Math.random):PlanSpec{
 const pair=(a:Step,b:Step):Step[]=>rnd()<0.5?[a,b]:[b,a];
 return{steps:[...pair('TURN_LEFT','TURN_RIGHT'),...pair('LOOK_UP','LOOK_DOWN')],voiceCode:''}}
export function validPlan(steps:unknown):steps is Step[]{
 if(!Array.isArray(steps)||steps.length!==4||!steps.every(isStep))return false;
 const [a,b,c,d]=steps as Step[];
 return new Set([a,b]).size===2&&a!=='LOOK_UP'&&a!=='LOOK_DOWN'&&b!=='LOOK_UP'&&b!=='LOOK_DOWN'
  &&new Set([c,d]).size===2&&(c==='LOOK_UP'||c==='LOOK_DOWN')&&(d==='LOOK_UP'||d==='LOOK_DOWN')}

export function validDescriptor(d:unknown):d is number[]{
 return Array.isArray(d)&&d.length===DESC_LEN&&d.every(x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<5)&&d.some(x=>Math.abs(x)>1e-6)}
export function euclid(a:number[],b:number[]):number{let s=0;for(let i=0;i<a.length;i++){const d=a[i]-b[i];s+=d*d}return Math.sqrt(s)}
export const median=(v:number[])=>{const s=[...v].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};

export const MATCH={
 threshold:0.5, // میانهٔ فاصله تا الگوی عکس ۳×۴ باید ≤ این مقدار باشد (face-api: ۰٫۶ = حد معمول؛ ۰٫۵ سخت‌گیرانه‌تر)
 hardMax:0.6,   // هیچ فریمی نباید از این بدتر باشد
 minFrames:3,maxFrames:8,
 maxSpread:0.55 // فریم‌های زنده باید به یک نفر تعلق داشته باشند
};
export type MatchResult={ok:true;median:number;worst:number}|{ok:false;reason:'BAD_TEMPLATE'|'BAD_FRAMES'|'FEW_FRAMES'|'IDENTICAL_FRAMES'|'INCONSISTENT'|'NO_MATCH';median?:number};

/** الگوی عکس ۳×۴ را با چند فریم زندهٔ ثبت‌شده مقایسه می‌کند. */
export function decideMatch(template:unknown,live:unknown,o:Partial<typeof MATCH>={}):MatchResult{
 const c={...MATCH,...o};
 if(!validDescriptor(template))return{ok:false,reason:'BAD_TEMPLATE'};
 if(!Array.isArray(live)||live.length>c.maxFrames||!live.every(validDescriptor))return{ok:false,reason:'BAD_FRAMES'};
 const L=live as number[][];if(L.length<c.minFrames)return{ok:false,reason:'FEW_FRAMES'};
 let spread=0,minPair=Infinity;
 for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const d=euclid(L[i],L[j]);spread=Math.max(spread,d);minPair=Math.min(minPair,d)}
 if(minPair<1e-4)return{ok:false,reason:'IDENTICAL_FRAMES'}; // بردار تکراری = بازپخش/جعل (فریم واقعی هرگز دقیقاً یکسان نیست)
 if(spread>c.maxSpread)return{ok:false,reason:'INCONSISTENT'};
 const ds=L.map(x=>euclid(template,x)),m=median(ds),worst=Math.max(...ds);
 if(m>c.threshold||worst>c.hardMax)return{ok:false,reason:'NO_MATCH',median:m};
 return{ok:true,median:m,worst}}

/** مرحله‌های نمونه‌برداری چهره در طول فرایند؛ تطابق باید در همهٔ آن‌ها برقرار باشد، نه فقط در ابتدا. */
export const PHASES=['FACE','YAW','PITCH'] as const;
export type Phase=typeof PHASES[number];
export type SessionMatch={ok:true;median:number;worst:number;perPhase:Record<string,number>}|{ok:false;reason:string;phase?:string;median?:number};
/** تطابق چهره در کل فرایند: هر مرحله دست‌کم یک نمونه؛ همهٔ نمونه‌ها یک نفر؛ و هر مرحله جداگانه نزدیک الگو. */
export function decideSessionMatch(template:unknown,byPhase:Partial<Record<Phase,unknown>>,o:Partial<typeof MATCH>={}):SessionMatch{
 const c={...MATCH,maxFrames:24,...o};const all:number[][]=[];const perPhase:Record<string,number>={};
 if(!validDescriptor(template))return{ok:false,reason:'BAD_TEMPLATE'};
 for(const p of PHASES){const L=byPhase[p];
  if(!Array.isArray(L)||L.length<1||!L.every(validDescriptor))return{ok:false,reason:'MISSING_PHASE',phase:p};
  const m=median((L as number[][]).map(x=>euclid(template,x)));perPhase[p]=m;
  if(m>c.threshold+0.05)return{ok:false,reason:'PHASE_MISMATCH',phase:p,median:m};
  all.push(...(L as number[][]))}
 const r=decideMatch(template,all,c);if(!r.ok)return{ok:false,reason:r.reason,median:r.median};
 return{ok:true,median:r.median,worst:r.worst,perPhase}}

// ───────────────────────── تطبیق سه‌ناحیه‌ای + گالری الگوها ─────────────────────────
// مشکل نسخهٔ قبل: یک آستانهٔ سخت (میانه ≤ ۰٫۵) بین «عکس ۳×۴ استودیویی/قدیمی» و «وب‌کم امروز» فاصله‌های مجاز واقعی (۰٫۵–۰٫۶۵) را رد می‌کرد؛
// رد = سوختن یک تلاش + چالش جدید؛ پس از ۵ بار قفل ۱۵دقیقه‌ای. اکنون:
//   ACCEPT : میانه ≤ ۰٫۵ و بدترین فریم ≤ ۰٫۶ (همان سخت‌گیری قبلی برای ورود خودکار)
//   GRAY   : میانه ≤ ۰٫۶۵ (ظاهر متفاوت، سن، ریش، وزن...) ← هرگز ورود خودکار نیست؛ به REVIEW (بررسی انسانی) می‌رود، نه رد و قفل
//   REJECT : بالاتر ← فرد دیگر.
export const BAND={accept:0.5,acceptWorst:0.6,review:0.65,reviewWorst:0.75,phaseSlack:0.05,maxSpread:0.55,minFrames:3,maxFrames:8};
export type Band='ACCEPT'|'GRAY';
export type BandedMatch={ok:true;band:Band;median:number;worst:number}|{ok:false;reason:'BAD_TEMPLATE'|'BAD_FRAMES'|'FEW_FRAMES'|'IDENTICAL_FRAMES'|'INCONSISTENT'|'NO_MATCH';median?:number};
/** الگوها: [الگوی اصلی عکس ۳×۴، ...الگوهای تطبیقی]. فاصلهٔ هر فریم = نزدیک‌ترین الگو. */
export const minDist=(templates:number[][],x:number[])=>{let m=Infinity;for(const t of templates){const d=euclid(t,x);if(d<m)m=d}return m};
const validTemplates=(t:unknown):number[][]|null=>{const a=Array.isArray(t)&&t.length&&Array.isArray(t[0])?t as unknown[]:[t];const ok=a.filter(validDescriptor) as number[][];return ok.length&&validDescriptor(a[0])?ok:null};
export function decideMatchBanded(templates:unknown,live:unknown,o:Partial<typeof BAND>={}):BandedMatch{
 const c={...BAND,...o};const T=validTemplates(templates);
 if(!T)return{ok:false,reason:'BAD_TEMPLATE'};
 if(!Array.isArray(live)||live.length>c.maxFrames||!live.every(validDescriptor))return{ok:false,reason:'BAD_FRAMES'};
 const L=live as number[][];if(L.length<c.minFrames)return{ok:false,reason:'FEW_FRAMES'};
 let spread=0,minPair=Infinity;
 for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const d=euclid(L[i],L[j]);spread=Math.max(spread,d);minPair=Math.min(minPair,d)}
 if(minPair<1e-4)return{ok:false,reason:'IDENTICAL_FRAMES'};
 if(spread>c.maxSpread)return{ok:false,reason:'INCONSISTENT'};
 const ds=L.map(x=>minDist(T,x)),m=median(ds),worst=Math.max(...ds);
 if(m<=c.accept&&worst<=c.acceptWorst)return{ok:true,band:'ACCEPT',median:m,worst};
 if(m<=c.review&&worst<=c.reviewWorst)return{ok:true,band:'GRAY',median:m,worst};
 return{ok:false,reason:'NO_MATCH',median:m}}
export type SessionBanded={ok:true;band:Band;median:number;worst:number;perPhase:Record<string,number>}|{ok:false;reason:string;phase?:string;median?:number};
export function decideSessionMatchBanded(templates:unknown,byPhase:Partial<Record<Phase,unknown>>,o:Partial<typeof BAND>={}):SessionBanded{
 const c={...BAND,maxFrames:24,...o};const T=validTemplates(templates);const all:number[][]=[];const perPhase:Record<string,number>={};let gray=false;
 if(!T)return{ok:false,reason:'BAD_TEMPLATE'};
 for(const p of PHASES){const L=byPhase[p];
  if(!Array.isArray(L)||L.length<1||!L.every(validDescriptor))return{ok:false,reason:'MISSING_PHASE',phase:p};
  const m=median((L as number[][]).map(x=>minDist(T,x)));perPhase[p]=m;
  if(m>c.review+c.phaseSlack)return{ok:false,reason:'PHASE_MISMATCH',phase:p,median:m};
  if(m>c.accept+c.phaseSlack)gray=true;
  all.push(...(L as number[][]))}
 const r=decideMatchBanded(T,all,c);if(!r.ok)return{ok:false,reason:r.reason,median:r.median};
 return{ok:true,band:gray||r.band==='GRAY'?'GRAY':'ACCEPT',median:r.median,worst:r.worst,perPhase}}
