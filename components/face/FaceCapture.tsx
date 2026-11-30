'use client';
import {useEffect,useRef,useState} from 'react';
import {loadFaceApi,FrameSampler,cameraInfo} from '@/lib/face/client';
import {detectEnv,diagnose,type Diagnosis} from '@/lib/face/env';
import {openCamera,settleOpen,stopStream} from '@/lib/face/camera';
import {assessFrames,HINT_FA} from '@/lib/face/quality';
import {analyzeSteps,toRow,isFrontal,type Frame} from '@/lib/face/liveness';
import {STEP_TEXT_FA,type Step} from '@/lib/face/core';
import {useI18n} from '@/components/i18n/I18nProvider';

export type FaceSession={challengeId:string;steps:Step[];voiceCode?:string;expiresAt?:string};
export type FaceResult={challengeId:string};
const STAGE=['FACE','YAW','PITCH'] as const;
const LABELS=['تطبیق چهره','حرکت سر چپ و راست','حرکت سر بالا و پایین','تأیید نهایی'];
const MAX_STAGE_MS=100_000;

/**
 * تأیید زندهٔ چندمرحله‌ای: تطبیق چهره ← حرکت سر چپ/راست ← بالا/پایین ← تأیید نهایی (سرور).
 * هر مرحله به `${stepUrl}` ارسال می‌شود و سرور ترتیب/زمان/شواهد را خودش بررسی می‌کند. ویدئو ارسال نمی‌شود و هیچ صدایی ضبط نمی‌شود؛ فقط در مرحلهٔ ورود یک عکس ثابت (با رضایت کاربر) برای پرونده ارسال می‌شود.
 * پس از موفقیت همهٔ مرحله‌ها، onDone فراخوانی می‌شود و فراخواننده درخواست «تصمیم نهایی» را به سرور می‌فرستد.
 */

/** یک فریم JPEG کوچک (حداکثر ۴۸۰ پیکسل عرض) از ویدئوی زنده؛ فقط برای ضمیمه به پروندهٔ شهروند پس از تأیید هویت. */
function grabJpeg(v:HTMLVideoElement|null):string|undefined{
 try{if(!v||!v.videoWidth||!v.videoHeight)return undefined;const w=Math.min(480,v.videoWidth),h=Math.round(v.videoHeight*(w/v.videoWidth));
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');if(!x)return undefined;x.drawImage(v,0,0,w,h);
  return c.toDataURL('image/jpeg',0.8)}catch{return undefined}}
const STALL_MS=20_000;
export default function FaceCapture({session:init,stepUrl,onDone,onCancel,onDefer}:{session:FaceSession;stepUrl:string;onDone:(r:FaceResult)=>void;onCancel?:()=>void;onDefer?:(reason:'STALLED'|'TIMEOUT'|'CAMERA')=>Promise<string|void>}){
 const {t}=useI18n();const video=useRef<HTMLVideoElement>(null);
 const res=useRef<{fa:any;stream:MediaStream;sampler:FrameSampler;cam:any}|null>(null);
 const live=useRef<{frames:Frame[];descs:number[][];multi:number;submit:(extra?:any)=>Promise<void>}|null>(null);
 const [session,setSession]=useState(init);const [phase,setPhase]=useState<'consent'|'starting'|'run'>('consent');const [stage,setStage]=useState(0);const [run,setRun]=useState(0);
 const [cf,setCF]=useState(false);const [msg,setMsg]=useState('');const [err,setErr]=useState('');const [fatal,setFatal]=useState('');const [cam,setCam]=useState<'off'|'on'>('off');
 const [meter,setMeter]=useState(0);const [paused,setPaused]=useState(false);const [guide,setGuide]=useState<Diagnosis|null>(null);const [sending,setSending]=useState(false);const [stalled,setStalled]=useState(false);const [deferring,setDeferring]=useState(false);const [deferErr,setDeferErr]=useState('');

 const alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;stopStream(res.current?.stream,video.current)}},[]);
 async function begin(){
  setErr('');setPaused(false);setGuide(null);setPhase('starting');
  try{
   const env=detectEnv();const dg=diagnose(env);if(dg){setGuide(dg);throw new Error(t(dg.message))}
   const v=video.current!;
   const [fa,stream]=await settleOpen(openCamera(v,{lowEnd:env.lowEnd}),loadFaceApi('live'));
   if(!alive.current){stopStream(stream,v);return}
   stream.getVideoTracks()[0].onended=()=>{setFatal(t('دوربین قطع شد.'))};
   res.current={fa,stream,sampler:new FrameSampler(v,fa),cam:cameraInfo(stream)};setCam('on');setPhase('run')
  }catch(e:any){setPhase('consent');setErr(e?.message||t('خطا در راه‌اندازی دوربین.'))}}

 // حلقهٔ هر مرحله
 useEffect(()=>{
  if(phase!=='run'||fatal||paused)return;const R=res.current!;let stop=false,dead=false,busy=false;R.sampler.reset();setStalled(false);const stallT=setTimeout(()=>{if(!dead)setStalled(true)},STALL_MS);
  const st=stage,name=STAGE[st];const frames:Frame[]=[];const descs:number[][]=[];let multi=0,lastDesc=0,multiRun=0,errRun=0;const t0=Date.now();let prompts:{step:Step;t:number}[]=[];
  const mine:Step[]=st===1?session.steps.slice(0,2):st===2?session.steps.slice(2,4):[];
  setMsg(t('روبه‌روی دوربین بایستید و ثابت بمانید…'));setErr(e=>e);
  /* stop = توقف حلقهٔ نمونه‌برداری؛ dead = خروج از مرحله/unmount. ارسال نباید به stop وابسته باشد وگرنه بعد از «۳/۳» هرگز چیزی ارسال نمی‌شود. */
  const submit=async(extra:any={})=>{
   if(dead)return;setSending(true);
   try{
    const snap=name==='FACE'&&stepUrl==='/api/auth/face/step'?grabJpeg(video.current):undefined;     const body={challengeId:session.challengeId,stage:name,clientMs:R.sampler.now(),frames:frames.map(toRow),descriptors:descs,...(snap?{snapshot:snap}:{}),...extra};
    const r=await fetch(stepUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const j=await r.json().catch(()=>({error:t('خطای شبکه.')}));
    if(dead)return;
    if(r.ok){setErr('');if(j.done){stop=true;onDone({challengeId:session.challengeId})}else setStage(st+1);return}
    setErr(t(j.error||'خطای شبکه.'));
    if(j.session){setSession({challengeId:session.challengeId,steps:j.session.steps,voiceCode:j.session.voiceCode,expiresAt:j.session.expiresAt});setPaused(false);setStage(0);setRun(x=>x+1);return}
    if(!j.retry)setFatal(t(j.error||'خطای شبکه.'));else setPaused(true)
   }finally{setSending(false)}};
  live.current={frames,descs,get multi(){return multi},submit} as any;
  const timer=setInterval(async()=>{
   if(busy||stop)return;busy=true;
   try{
    if(R.sampler.now()>MAX_STAGE_MS){stop=true;setFatal(t('زمان تأیید به پایان رسید.'));return}
    const k=await R.sampler.tick();if(stop)return;errRun=0;
    if(k.faces===0){multiRun=0;setMeter(0);setMsg(name==='FACE'||!prompts.length?t('چهره‌ای دیده نمی‌شود؛ روبه‌روی دوربین بایستید.'):t('چهره از تصویر خارج شد؛ کمتر بچرخید (حدود نصف)، چهره باید همیشه دیده شود.'));return}
    /* یک تشخیص دوم لحظه‌ای (خطای آشکارساز) نباید مرحله را برای همیشه قفل کند؛ فقط دو چهرهٔ پایدار پشت‌سرهم مرحله را از نو شروع می‌کند. */
    if(k.faces===2){multiRun++;setMsg(t('فقط یک نفر باید مقابل دوربین باشد.'));if(multiRun>=5&&name==='FACE'){stop=true;setErr(t('دو چهره در تصویر دیده شد؛ فقط یک نفر مقابل دوربین باشد. دوباره تلاش می‌شود.'));setRun(x=>x+1)}return}
    multiRun=0;
    const f=k.frame!;if(f.w<0.22){setMsg(t('کمی نزدیک‌تر شوید.'));return}if(f.w>0.75){setMsg(t('کمی دورتر شوید.'));return}
    frames.push(f);if(frames.length>650)frames.shift();
    const front=isFrontal(k.pts!);
    const grab=async(max:number)=>{if(front&&descs.length<max&&f.t-lastDesc>600){const d=await R.sampler.describe();if(d&&!stop){descs.push(d);lastDesc=f.t}}};
    if(name==='FACE'){
     await grab(3);
     /* بازخورد پیشرفت و علت توقف: بدون این، کاربر فقط یک پیام ثابت می‌دید و نمی‌دانست چه چیزی کم است. */
     const waited=Date.now()-t0;
     const qh=assessFrames(frames);
     if(qh!=='OK'&&waited>2500)setMsg(t(HINT_FA[qh]));
     else if(waited>8000&&frames.length>=14&&descs.length<3)setMsg(t('چهره را کاملاً روبه‌رو و بدون چرخش نگه دارید.'));
     else if(waited>8000&&frames.length<14)setMsg(t('چهرهٔ پایدار دیده نمی‌شود؛ نور را بیشتر کنید و گوشی را ثابت نگه دارید.'));
     else setMsg(t('به دوربین نگاه کنید و چند لحظه ثابت بمانید…')+' ('+descs.length+'/3)');
     if(frames.length>=14&&descs.length>=3&&!multi){stop=true;await submit({consent:true,camera:R.cam,multiFace:multi})}
    }else if(name==='YAW'||name==='PITCH'){
     if(!prompts.length){if(frames.length<7){setMsg(t('سر را در حالت طبیعی ثابت نگه دارید…'));return}prompts=[{step:mine[0],t:f.t+1}]}
     const a=analyzeSteps(mine,frames,prompts);
     if(a.failed){frames.length=0;prompts=[];descs.length=0;setMeter(0);const FM:Record<string,string>={NO_NEUTRAL_START:'سر را ثابت نگه دارید؛ دوباره شروع می‌شود…',WRONG_DIRECTION:'جهت حرکت برعکس بود یا حرکت کافی نبود؛ دوباره و دقیقاً طبق دستور بچرخید.',TOO_SLOW:'دیر شد؛ دوباره شروع می‌شود. پس از دیدن دستور، سر را بچرخانید.',ABRUPT_MOTION:'حرکت خیلی ناگهانی بود؛ آرام‌تر بچرخید.',TOO_FAST_REACTION:'ابتدا سر را ثابت نگه دارید و پس از دیدن دستور بچرخید.'};setMsg(t(FM[a.failed]||'حرکت درست انجام نشد؛ دوباره و آرام‌تر تلاش کنید.'));return}
     if(a.complete){setMsg(t('به دوربین نگاه کنید…'));await grab(1);if(descs.length>=1){stop=true;await submit({prompts})}return}
     if(a.results.length===1&&prompts.length===1)prompts=[...prompts,{step:mine[1],t:f.t+1}];
     const cur=mine[Math.min(prompts.length,2)-1];
     setMeter(a.progress??0);
     setMsg(a.pending?.phase==='WAIT_RETURN'?t('اکنون سر را به حالت عادی برگردانید.'):t(STEP_TEXT_FA[cur]))
    }
   }catch(e){console.error('[face-capture]',e);if(++errRun>=8&&!stop){stop=true;setFatal(t('پردازش چهره روی این دستگاه ناموفق بود. صفحه را تازه کنید یا با مرورگر به‌روز (Chrome/Safari) تلاش کنید.'))}}finally{busy=false}},140);
  return()=>{stop=true;dead=true;clearTimeout(stallT);clearInterval(timer)}},[phase,stage,run,session.challengeId,fatal,paused]); // eslint-disable-line

 async function defer(reason:'STALLED'|'TIMEOUT'|'CAMERA'){
  if(!onDefer||deferring)return;setDeferring(true);setDeferErr('');
  try{const e=await onDefer(reason);if(e)setDeferErr(e)}catch{setDeferErr(t('خطای شبکه.'))}finally{setDeferring(false)}}
 // خطای فنی (پایان زمان/قطع دوربین): کاربر را معطل نکن؛ پرونده با برچسب «مشکوک/در حال بررسی» برای کارمند ارسال می‌شود.
 useEffect(()=>{if(fatal&&onDefer)void defer(/دوربین/.test(fatal)?'CAMERA':'TIMEOUT')},[fatal]); // eslint-disable-line


 return <div className="faceCap" dir="auto">
  <div className="faceVideoWrap"><video ref={video} muted playsInline className="faceVideo"/><div className="faceOval"/></div>
  <div className="faceSteps" aria-label={t('مراحل')}>{LABELS.map((l,i)=><span key={l} title={t(l)} className={i<stage?'done':i===stage?'cur':''}>{i<stage?'✓':i+1}</span>)}</div>
  <p style={{fontSize:12,margin:'4px 0'}}>{t(LABELS[Math.min(stage,3)])} · {t('دوربین')}: {cam==='on'?t('فعال'):t('خاموش')}</p>
  {phase==='consent'||phase==='starting'?<div>
   <label style={{display:'flex',gap:8,alignItems:'flex-start'}}><input type="checkbox" checked={cf} onChange={e=>setCF(e.target.checked)}/><span>{t('با پردازش تصویر چهرهٔ خود توسط دوربین برای تأیید هویت موافقم. ویدئو ذخیره نمی‌شود. هنگام ورود، یک عکس ثابت از چهرهٔ شما رمزنگاری و به پرونده‌های بازتان ضمیمه می‌شود تا کارمند مجاز بتواند هویت را بررسی کند.')}</span></label>
   {err&&<div className="errorBox">{err}</div>}
   {guide&&<ul style={{fontSize:13,margin:'6px 0',paddingInlineStart:18}}>{guide.advice.map(x=><li key={x}>{t(x)}</li>)}</ul>}
   {guide&&(guide.code==='IN_APP'||guide.code==='NO_API')&&<button type="button" className="btn" onClick={()=>{const u=location.href;(navigator.clipboard?.writeText(u)??Promise.reject()).then(()=>setErr(t('نشانی کپی شد؛ آن را در Chrome یا Safari باز کنید.')),()=>window.prompt(t('این نشانی را کپی کنید:'),u))}}>{t('کپی نشانی برای باز کردن در مرورگر')}</button>}
   <div style={{display:'flex',gap:8,marginTop:8}}><button type="button" className="btn primary" disabled={!cf||phase==='starting'} onClick={begin}>{phase==='starting'?t('در حال آماده‌سازی دوربین و مدل چهره…'):t('شروع و فعال‌کردن دوربین')}</button>{onCancel&&<button type="button" className="btn" onClick={onCancel}>{t('انصراف')}</button>}</div></div>
  :fatal?<><div className="errorBox">{fatal}</div>{deferring&&<p className="faceMsg">{t('در حال ارسال برای بررسی کارمند…')}</p>}{deferErr&&<div className="errorBox">{deferErr}</div>}<div style={{display:'flex',gap:8}}><button type="button" className="btn primary" onClick={()=>{const ok=res.current?.stream.getVideoTracks()[0]?.readyState==='live';if(!ok){stopStream(res.current?.stream,video.current);res.current=null;setCam('off');setPhase('consent')}setFatal('');setErr('');setStage(0);setRun(x=>x+1)}}>{t('تلاش دوباره')}</button>{onCancel&&<button type="button" className="btn" onClick={onCancel}>{t('انصراف')}</button>}</div></>
  :<>
   <p className="faceMsg" role="status">{sending?t('در حال بررسی…'):msg}</p>
   {stage>0&&!sending&&<div aria-label={t('میزان حرکت سر')} style={{height:8,borderRadius:4,background:'rgba(128,128,128,.25)',overflow:'hidden',margin:'4px 0'}}><div style={{height:'100%',width:Math.round(meter*100)+'%',background:meter>=1?'#16a34a':'#2563eb',transition:'width .12s'}}/></div>}
   {err&&<div className="errorBox" role="alert">{err}</div>}
   {paused&&!sending&&<button type="button" className="btn primary" onClick={()=>{setPaused(false);setErr('');setRun(x=>x+1)}}>{t('تلاش دوباره همین مرحله')}</button>}
   {onDefer&&stalled&&!sending&&<div style={{margin:'8px 0'}}><small>{t('اگر تأیید خودکار پیش نمی‌رود، می‌توانید بدون انتظار ادامه دهید؛ درخواست‌های شما «در حال بررسی» علامت می‌خورد تا کارمند هویت را تأیید کند.')}</small><div><button type="button" className="btn primary" disabled={deferring} onClick={()=>defer('STALLED')}>{deferring?t('در حال ارسال…'):t('ادامه و ارسال برای بررسی کارمند')}</button></div>{deferErr&&<div className="errorBox">{deferErr}</div>}</div>}
   {onCancel&&<button type="button" className="btn" onClick={onCancel}>{t('انصراف')}</button>}</>}
 </div>}
