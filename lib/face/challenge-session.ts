// ChallengeSession: ماشین وضعیت سمت سرور برای چالش چندمرحله‌ای (FACE ← YAW ← PITCH ← نهایی).
// هیچ تصمیمی به نتیجهٔ گزارش‌شدهٔ مرورگر تکیه نمی‌کند: ترتیب، زمان، یک‌بارمصرفی و هم‌زمانی با Store اتمی کنترل می‌شود
// و ردیابی حرکت در سرور دوباره تحلیل می‌شود. Store ساده است تا بدون دیتابیس قابل آزمون باشد (آداپتور Prisma: session-store.ts).
import {buildPlan,validPlan,validDescriptor,decideMatchBanded,decideSessionMatchBanded,euclid,median,type Step,type Phase} from './core';
import {analyzeSteps,parseFrames,type Frame} from './liveness';
import {analyzeFrames,analyzeCamera,parseCamera,fuse,type Check,type CameraInfo,type Outcome} from './anti-spoofing';

export const STAGES=['FACE','YAW','PITCH'] as const;
export type Stage=typeof STAGES[number];
export const FACE_TTL_MS=5*60_000,FACE_MAX_ATTEMPTS=5,SOFT_MAX=8,ABS_MAX_MS=15*60_000,STAGE_MAX_MS=120_000;
export const STAGE_MIN_MS:Record<Stage,number>={FACE:1200,YAW:2000,PITCH:2000};
export type Purpose='LOGIN'|'REGISTER'|'FAMILY_VERIFY';
export type Row={id:string;purpose:string;userId:string|null;familyMemberId:string|null;steps:string;method:string;voiceCode:string;stage:number;attempts:number;softFails:number;
 expiresAt:Date;consumedAt:Date|null;createdAt:Date;busyUntil:Date|null;progress:string;evidenceEnc:string|null;outcome:string|null;riskScore:number|null};
export interface Store{
 get(id:string):Promise<Row|null>;
 /** CAS اتمی: فقط اگر مصرف/منقضی/مشغول نباشد، stage برابر expect و attempts<max باشد؛ در غیر این صورت null. */
 claim(id:string,expect:number,now:Date,busyMs:number,max:number):Promise<Row|null>;
 save(id:string,patch:Partial<Row>):Promise<void>; // busyUntil را هم از بین می‌برد مگر در patch آمده باشد
 consume(id:string,now:Date,outcome:string,risk:number):Promise<boolean>;
}
export type Cipher={enc:(s:string)=>string;dec:(s:string)=>string};
/** template = عکس ۳×۴ (الگوی اصلی)؛ gallery = الگوهای تطبیقی (اختیاری). تطبیق با نزدیک‌ترین الگو انجام می‌شود. */
export type Ctx={now:number;cipher:Cipher;template:number[]|null;gallery?:number[][];rnd?:()=>number};
/** نگاشت دلیل تطبیق به کد پاسخ: فقط NO_MATCH/PHASE_MISMATCH واقعی شکست سخت (هویت دیگر) است؛
 *  خطای فنی/الگو و ناکافی‌بودن نمونه هرگز «عدم تطابق هویت» نیست و تلاش را نمی‌سوزاند. */
const matchFail=(reason:string):{code:string;soft:boolean}=>{
 if(reason==='NO_MATCH')return{code:'FACE_MISMATCH',soft:false};
 if(reason==='PHASE_MISMATCH')return{code:'FACE_PHASE_MISMATCH',soft:false};
 if(reason==='IDENTICAL_FRAMES')return{code:'FACE_IDENTICAL_FRAMES',soft:false};
 if(reason==='BAD_TEMPLATE'||reason==='MISSING_PHASE')return{code:'PROCESSING_ERROR',soft:true};
 return{code:'FACE_'+reason,soft:true}};
const refs=(ctx:Ctx):number[][]|null=>ctx.template?[ctx.template,...(ctx.gallery??[])]:null;
export type Fail={ok:false;code:string;soft:boolean;retry:boolean;remaining:number;locked?:boolean;session?:{steps:Step[];voiceCode:string;expiresAt:string}};
export type StageOk={ok:true;next:number;done:boolean};

type EV={descriptors:Partial<Record<Phase,number[][]>>;frames:Partial<Record<Stage,Frame[]>>;prompts:Partial<Record<Stage,{step:Step;t:number}[]>>;
 camera?:CameraInfo};
type Progress={consent:{face?:string};stages:Partial<Record<Stage,{at:string;clientMs:number}>>;/** آخرین خطای قابل‌اصلاح (سرور)؛ ساعت مرحله از اینجا دوباره شروع می‌شود تا مکث/تلاش مجدد کاربر «مهلت مرحله» را نسوزاند. */retryAt?:string};
const parse=<T,>(s:string|null|undefined,d:T):T=>{try{return s?JSON.parse(s):d}catch{return d}};

export function newSpec(ctx:{now:number;rnd?:()=>number}){const p=buildPlan(ctx.rnd);return{steps:p.steps,voiceCode:p.voiceCode,expiresAt:new Date(ctx.now+FACE_TTL_MS)}}
export const publicSession=(r:Row)=>({challengeId:r.id,steps:parse<Step[]>(r.steps,[]),voiceCode:r.voiceCode,expiresAt:r.expiresAt.toISOString(),stage:r.stage});

type Eval={ok:true;ev:EV;progress:Progress;clientMs:number}|{ok:false;code:string;soft:boolean};
const bad=(code:string,soft=false):Eval=>({ok:false,code,soft});
const obj=(x:unknown):Record<string,any>|null=>x&&typeof x==='object'&&!Array.isArray(x)?x as any:null;
function descs(x:unknown,min:number,max:number):number[][]|null{
 if(!Array.isArray(x)||x.length<min||x.length>max||!x.every(validDescriptor))return null;return x as number[][]}
const nums=(fs:Frame[],k:keyof Frame)=>fs.map(f=>f[k]);

function evaluate(stage:Stage,row:Row,payload:unknown,ev:EV,pr:Progress,ctx:Ctx):Eval{
 const p=obj(payload);if(!p)return bad('BAD_PAYLOAD');
 const steps=parse<Step[]>(row.steps,[]);if(!validPlan(steps))return bad('BAD_PLAN');
 // — زمان: سرور مرجع است
 const idx=STAGES.indexOf(stage),baseAt=idx===0?row.createdAt.getTime():Date.parse(pr.stages[STAGES[idx-1]]?.at??''),retryAt=pr.retryAt?Date.parse(pr.retryAt):NaN,
  prevAt=Number.isFinite(baseAt)&&Number.isFinite(retryAt)&&retryAt>baseAt&&retryAt<=ctx.now?retryAt:baseAt; // پس از خطای قابل‌اصلاح، مرجع زمان = لحظهٔ همان خطا (سرور)؛ هیچ‌وقت از پایان مرحلهٔ قبل عقب‌تر نمی‌رود
 const gap=ctx.now-prevAt;const clientMs=p.clientMs;
 if(!Number.isFinite(prevAt)||typeof clientMs!=='number'||!Number.isFinite(clientMs))return bad('BAD_TIMING');
 // مرحلهٔ FACE از لحظهٔ صدور چالش حساب می‌شود و رضایت‌نامه + بارگذاری مدل‌های چهره (روی موبایل کند می‌تواند > ۲ دقیقه شود) را هم دربر دارد؛
 // پیش‌تر همین باعث «شکست سخت» (سوختن یک تلاش و در ورود، قفل ۱۵دقیقه‌ای پس از ۵ بار) می‌شد. سقف اکنون عمر چالش (FACE_TTL_MS) است؛
 // زمان واقعیِ ضبط (clientMs) همچنان حداکثر STAGE_MAX_MS است و مرحله‌های بعدی سقف قبلی را دارند.
 const retried=prevAt!==baseAt; // این مرحله پیش‌تر خطای قابل‌اصلاح داشته؛ مکث کاربر برای اصلاح نور/زاویه جزو «مهلت مرحله» نیست
 if(!retried&&gap>(stage==='FACE'?FACE_TTL_MS:STAGE_MAX_MS))return bad('STAGE_TIMEOUT'); // مهلت واقعی همچنان با expiresAt (حداکثر ABS_MAX_MS)، سقف clientMs و SOFT_MAX کنترل می‌شود
 if(clientMs>gap+1500||clientMs<STAGE_MIN_MS[stage]||clientMs>STAGE_MAX_MS)return bad('CLOCK');
 const frames=parseFrames(p.frames);if(!frames)return bad('BAD_FRAMES');
 if(frames.length&&frames[frames.length-1].t>clientMs+250)return bad('CLOCK');
 const prog:Progress={...pr,stages:{...pr.stages,[stage]:{at:new Date(ctx.now).toISOString(),clientMs}}};
 const out=(e:EV,p2:Progress=prog):Eval=>({ok:true,ev:e,progress:p2,clientMs});
 const phase=stage as Phase;

 if(stage==='FACE'){
  if(p.consent!==true)return bad('NO_CONSENT',true);
  if(frames.length<6)return bad('NO_FACE',true);
  if(typeof p.multiFace==='number'&&p.multiFace>0)return bad('MULTIPLE_FACES',true);
  const d=descs(p.descriptors,3,6);if(!d)return bad('NO_FACE',true);
  const lum=median(nums(frames,'lum')),w=median(nums(frames,'w')),sh=median(nums(frames,'sharp')),yaw=median(nums(frames,'yaw')),roll=Math.max(...nums(frames,'roll').map(Math.abs));
  if(lum<45||lum>215)return bad('BAD_LIGHT',true);
  if(w<0.22||w>0.75)return bad('BAD_DISTANCE',true);
  if(sh<1.2)return bad('BLURRY',true);
  if(Math.abs(yaw-0.5)>0.12||roll>15)return bad('BAD_ANGLE',true);
  // ناحیهٔ خاکستری (ظاهر متفاوت) اینجا رد نمی‌شود؛ تصمیم نهایی آن را به REVIEW می‌برد. فقط «فرد دیگر» رد می‌شود.
  if(refs(ctx)){const m=decideMatchBanded(refs(ctx),d,{minFrames:3,maxFrames:6});if(!m.ok){const mf=matchFail(m.reason);return bad(mf.code,mf.soft)}}
  else if(d.some((x,i)=>d.some((y,j)=>i<j&&x.every((v,k)=>v===y[k]))))return bad('FACE_IDENTICAL_FRAMES'); // بردار دقیقاً تکراری = بازپخش
  pr.consent.face=new Date(ctx.now).toISOString();
  return out({...ev,descriptors:{...ev.descriptors,FACE:d},frames:{...ev.frames,FACE:frames},camera:parseCamera(p.camera)},{...prog,consent:{...pr.consent}})}

 if(stage==='YAW'||stage==='PITCH'){
  const mine=stage==='YAW'?steps.slice(0,2):steps.slice(2,4);
  const pm=Array.isArray(p.prompts)?p.prompts.filter((x:any)=>x&&mine.includes(x.step)&&typeof x.t==='number'&&Number.isFinite(x.t)):[];
  if(pm.length!==2||pm[0].step!==mine[0]||pm[1].step!==mine[1])return bad('NO_PROMPTS');
  const d=descs(p.descriptors,1,3);if(!d)return bad('NO_FACE',true);
  const a=analyzeSteps(mine,frames,pm);
  if(!a.complete)return a.failed==='NO_NEUTRAL_START'||!a.failed?bad('HEAD_INCOMPLETE',true):bad('HEAD_'+a.failed);
  if(refs(ctx)){const m=decideMatchBanded(refs(ctx),[...d,...(ev.descriptors.FACE??[]).slice(0,2)],{minFrames:3,maxFrames:8,accept:0.55,review:0.7,acceptWorst:0.65,reviewWorst:0.8});if(!m.ok){const mf=matchFail(m.reason);return bad(mf.code,mf.soft)}}
  return out({...ev,descriptors:{...ev.descriptors,[phase]:d},frames:{...ev.frames,[stage]:frames},prompts:{...ev.prompts,[stage]:pm}})}

 return bad('BAD_STAGE')}

function rotated(row:Row,ctx:Ctx){const s=newSpec(ctx);
 return{steps:JSON.stringify(s.steps),voiceCode:s.voiceCode,stage:0,progress:'{}',evidenceEnc:null,expiresAt:new Date(Math.min(ctx.now+FACE_TTL_MS,row.createdAt.getTime()+ABS_MAX_MS))}}

/** شکست مرحله: خطای قابل‌اصلاح (soft) برنامه را حفظ می‌کند؛ شکست امنیتی/ساختاری برنامهٔ جدید تصادفی می‌سازد و یک تلاش را می‌سوزاند. */
async function failure(store:Store,row:Row,code:string,soft:boolean,ctx:Ctx):Promise<Fail>{
 const softFails=row.softFails+(soft?1:0);const hard=!soft||softFails>=SOFT_MAX;
 if(!hard){
  /* خطای قابل‌اصلاح: ساعت مرحله را از همین لحظه دوباره شروع کن و عمر چالش را (حداکثر تا ABS_MAX_MS از صدور و فقط SOFT_MAX بار) تمدید کن؛
     وگرنه کاربری که نور/زاویه را اصلاح می‌کند وسط کار با «منقضی/مهلت تمام شد» به شکست سخت می‌خورد. تعداد تلاش‌های سوخته و سقف SOFT_MAX دست‌نخورده می‌مانند. */
  const pr=parse<Progress>(row.progress,{consent:{},stages:{}});if(!pr.consent)pr.consent={};if(!pr.stages)pr.stages={};pr.retryAt=new Date(ctx.now).toISOString();
  const expiresAt=new Date(Math.min(Math.max(row.expiresAt.getTime(),ctx.now+FACE_TTL_MS),row.createdAt.getTime()+ABS_MAX_MS));
  await store.save(row.id,{softFails,busyUntil:null,progress:JSON.stringify(pr),expiresAt});return{ok:false,code,soft:true,retry:true,remaining:FACE_MAX_ATTEMPTS-row.attempts}}
 const attempts=row.attempts+1;
 if(attempts>=FACE_MAX_ATTEMPTS){await store.save(row.id,{attempts,consumedAt:new Date(ctx.now),outcome:'REJECT',softFails});return{ok:false,code,soft:false,retry:false,remaining:0,locked:true}}
 const r=rotated(row,ctx);await store.save(row.id,{...r,attempts,softFails:0});
 return{ok:false,code,soft:false,retry:true,remaining:FACE_MAX_ATTEMPTS-attempts,session:{steps:JSON.parse(r.steps),voiceCode:r.voiceCode,expiresAt:r.expiresAt.toISOString()}}}

export async function runStage(store:Store,id:string,stage:Stage,payload:unknown,ctx:Ctx):Promise<StageOk|Fail>{
 const dead:Fail={ok:false,code:'INVALID_OR_BUSY',soft:false,retry:false,remaining:0};
 if(typeof id!=='string'||id.length>64||!STAGES.includes(stage))return dead;
 const row=await store.claim(id,STAGES.indexOf(stage),new Date(ctx.now),20_000,FACE_MAX_ATTEMPTS);
 if(!row)return dead;
 try{
  const ev=parse<EV>(row.evidenceEnc?ctx.cipher.dec(row.evidenceEnc):null,{descriptors:{},frames:{},prompts:{}});
  const pr=parse<Progress>(row.progress,{consent:{},stages:{}});if(!pr.consent)pr.consent={};if(!pr.stages)pr.stages={};
  const r=await evaluate(stage,row,payload,ev,pr,ctx);
  if(!r.ok)return failure(store,row,r.code,r.soft,ctx);
  const next=STAGES.indexOf(stage)+1;
  await store.save(row.id,{stage:next,progress:JSON.stringify(r.progress),evidenceEnc:ctx.cipher.enc(JSON.stringify(r.ev)),busyUntil:null});
  return{ok:true,next,done:next===STAGES.length}
 }catch{await store.save(row.id,{busyUntil:null}).catch(()=>{});return{ok:false,code:'PROCESSING_ERROR',soft:true,retry:true,remaining:FACE_MAX_ATTEMPTS-row.attempts}}}

export type FinalReport={version:3;purpose:string;outcome:Outcome;risk:number;steps:Step[];
 match:{median:number;worst:number;perPhase:Record<string,number>;band?:string}|null;
 timings:{issuedAt:string;stages:Progress['stages'];totalMs:number;head:{step:string;onsetMs?:number;peakMs?:number;returnMs?:number;peak?:number}[]};
 consent:Progress['consent'];
 camera:{label?:string;width?:number;height?:number}|null;checks:{id:string;status:string;hard:boolean;detail?:string}[];hardFails:string[];warnings:string[];limitations:string[]};
/** adapt: نمونهٔ چهرهٔ زنده برای به‌روزرسانی گالری؛ فقط در حافظه و فقط برای ورود ACCEPT با ریسک کم (پس از تصمیم هیچ بردار خامی ذخیره نمی‌شود، مگر همین یک نمونه در گالریِ رمزنگاری‌شده). */
export type Final={ok:true;outcome:'ACCEPT'|'REVIEW';report:FinalReport;risk:number;row:Row;adapt:number[]|null}|Fail;

/** تصمیم نهایی: همهٔ شواهد مراحل از سرور خوانده می‌شود (نه از درخواست). یک‌بارمصرف: ACCEPT/REVIEW چالش را می‌بندد. */
export async function runFinal(store:Store,id:string,ctx:Ctx):Promise<Final>{
 const dead:Fail={ok:false,code:'INVALID_OR_BUSY',soft:false,retry:false,remaining:0};
 if(typeof id!=='string'||id.length>64)return dead;
 const row=await store.claim(id,STAGES.length,new Date(ctx.now),20_000,FACE_MAX_ATTEMPTS);if(!row)return dead;
 try{
  const steps=parse<Step[]>(row.steps,[]);if(!validPlan(steps)||!row.evidenceEnc)return failure(store,row,'BAD_PLAN',false,ctx);
  const ev=parse<EV>(ctx.cipher.dec(row.evidenceEnc),{descriptors:{},frames:{},prompts:{}});const pr=parse<Progress>(row.progress,{consent:{},stages:{}});
  if(!ctx.template)return failure(store,row,'NO_TEMPLATE',false,ctx);
  const checks:Check[]=[];const lim=['face_descriptors_client_computed','heuristic_antispoofing_not_certified'];
  const m=decideSessionMatchBanded(refs(ctx),ev.descriptors);
  if(!m.ok){const mf=matchFail(m.reason);return failure(store,row,mf.code,mf.soft,ctx)}
  if(!ev.camera)return failure(store,row,'MISSING_EVIDENCE',false,ctx);
  checks.push(...analyzeFrames(ev.frames as Record<string,Frame[]>),...analyzeCamera(ev.camera));
  // ناحیهٔ خاکستری: چهره شبیه است ولی به‌اندازهٔ کافی نزدیک نیست ← هرگز ورود خودکار؛ بررسی انسانی (نه رد و نه قفل).
  checks.push({id:'FACE_GRAY_ZONE',status:m.band==='GRAY'?'warn':'pass',hard:false,weight:0.5});
  // ترتیب و زمان مراحل (سرور): هر مرحله بعد از قبلی ثبت شده و کل زمان داخل اعتبار چالش است
  const ts=STAGES.map(s=>Date.parse(pr.stages[s]?.at??''));
  const ordered=ts.every((t,i)=>Number.isFinite(t)&&(i===0||t>ts[i-1]))&&ts[0]>=row.createdAt.getTime()&&ctx.now<=row.expiresAt.getTime()+5000;
  checks.push({id:'SERVER_STAGE_ORDER',status:ordered?'pass':'fail',hard:true,weight:1});
  const head=[...analyzeSteps(steps.slice(0,2),ev.frames.YAW??[],ev.prompts.YAW).results,...analyzeSteps(steps.slice(2,4),ev.frames.PITCH??[],ev.prompts.PITCH).results];
  const fz=fuse(checks);
  const report:FinalReport={version:3,purpose:row.purpose,outcome:fz.outcome,risk:fz.risk,steps,match:{median:m.median,worst:m.worst,perPhase:m.perPhase,band:m.band},
   timings:{issuedAt:row.createdAt.toISOString(),stages:pr.stages,totalMs:ts[STAGES.length-1]-row.createdAt.getTime(),head:head.map(h=>({step:h.step,onsetMs:h.onsetMs,peakMs:h.peakMs,returnMs:h.returnMs,peak:h.peak}))},
   consent:pr.consent,camera:{label:ev.camera.label,width:ev.camera.width,height:ev.camera.height},
   checks:checks.map(c=>({id:c.id,status:c.status,hard:c.hard,detail:c.detail})),hardFails:fz.hardFails,warnings:fz.warnings,limitations:lim};
  if(fz.outcome==='REJECT')return failure(store,row,fz.hardFails[0]??'REJECTED',false,ctx);
  const done=await store.consume(row.id,new Date(ctx.now),fz.outcome,fz.risk);
  if(!done)return dead;
  await store.save(row.id,{evidenceEnc:null,busyUntil:null}); // کمینه‌سازی: فریم‌ها/بردارها پس از تصمیم پاک می‌شوند؛ فقط گزارش خلاصه می‌ماند
  const adapt=fz.outcome==='ACCEPT'&&m.band==='ACCEPT'&&fz.risk<=0.2&&ctx.template?(ev.descriptors.FACE??[]).reduce<number[]|null>((best,x)=>!best||euclid(ctx.template!,x)<euclid(ctx.template!,best)?x:best,null):null;
  return{ok:true,outcome:fz.outcome,report,risk:fz.risk,row,adapt}
 }catch{await store.save(row.id,{busyUntil:null}).catch(()=>{});return{ok:false,code:'PROCESSING_ERROR',soft:true,retry:true,remaining:FACE_MAX_ATTEMPTS-row.attempts}}}
