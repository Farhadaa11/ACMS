// پایداری تأیید چهره روی دستگاه‌های واقعی + تغییر ظاهر افراد. دادهٔ ورودی شبیه‌ساز است (نه ضبط واقعی دوربین):
// این آزمون‌ها منطق را می‌سنجند؛ کالیبراسیون نهایی آستانه‌ها باید با دادهٔ میدانی انجام شود.
import test from 'node:test';import assert from 'node:assert/strict';
import {analyzeSteps,continuity,toRow,type Frame} from '../lib/face/liveness';
import {decideMatch,decideMatchBanded,decideSessionMatchBanded,euclid,type Step} from '../lib/face/core';
import {planUpdate,parseGallery,GALLERY} from '../lib/face/gallery-core';
import {runStage,runFinal,type Row} from '../lib/face/challenge-session';
import {prng,gauss,person,sample,MemStore,ctxOf,headFrames} from './helpers/face-sim';

// ───────── ردیاب حرکت سر روی گوشی‌های کند/متوسط/نویزی ─────────
type Prof={dt:number;yawPeak:number;pitchPeak:number;ramp:number;jit:number;pjit:number;spike:number};
function trace(steps:Step[],p:Prof,seed:number){
 const r=prng(seed);const fr:Frame[]=[];const prompts:{step:Step;t:number}[]=[];let t=0;
 const push=(yaw:number,pitch:number)=>{t+=p.dt*(0.85+r()*0.3);let y=yaw+gauss(r)*p.jit;const pi=pitch+gauss(r)*p.pjit;if(r()<p.spike)y+=(r()<0.5?1:-1)*0.18;
  fr.push({t:Math.round(t),yaw:y,pitch:pi,roll:1,w:0.4,mar:0.3,lum:120,sharp:4,diff:0.3,bg:0.2,fc:1})};
 const off={yaw:(r()-0.5)*0.05,pitch:(r()-0.5)*0.05};
 for(let i=0;i<8;i++)push(0.5,0.55);
 const T:Record<string,['yaw'|'pitch',number]>={TURN_LEFT:['yaw',+p.yawPeak],TURN_RIGHT:['yaw',-p.yawPeak],LOOK_UP:['pitch',-p.pitchPeak],LOOK_DOWN:['pitch',+p.pitchPeak]};
 for(const s of steps){const [ax,v]=T[s];prompts.push({step:s,t:t+1});
  for(let i=0;i<Math.round(500/p.dt);i++)push(0.5,0.55);
  const n=Math.max(1,Math.round(p.ramp/p.dt));
  for(let k=1;k<=n;k++){const f=k/n;push(0.5+(ax==='yaw'?v*f:0),0.55+(ax==='pitch'?v*f:0))}
  for(let i=0;i<Math.max(1,Math.round(250/p.dt));i++)push(0.5+(ax==='yaw'?v:0),0.55+(ax==='pitch'?v:0));
  for(let k=n-1;k>=0;k--){const f=k/n;push(0.5+(ax==='yaw'?v*f:0)+(k===0?off.yaw:0),0.55+(ax==='pitch'?v*f:0)+(k===0?off.pitch:0))}
  for(let i=0;i<4;i++)push(0.5+off.yaw,0.55+off.pitch)}
 return{frames:fr,prompts}}
const PROFILES:Record<string,Prof>={
 fast:{dt:140,yawPeak:0.18,pitchPeak:0.10,ramp:500,jit:0.006,pjit:0.010,spike:0},
 mid:{dt:250,yawPeak:0.15,pitchPeak:0.085,ramp:400,jit:0.008,pjit:0.014,spike:0},
 slow:{dt:400,yawPeak:0.15,pitchPeak:0.085,ramp:400,jit:0.008,pjit:0.014,spike:0},
 noisy:{dt:200,yawPeak:0.16,pitchPeak:0.09,ramp:450,jit:0.01,pjit:0.02,spike:0.10}};
const rate=(prof:Prof,axis:'yaw'|'pitch',N=200)=>{let ok=0;for(let i=0;i<N;i++){
 const st:Step[]=axis==='yaw'?(i%2?['TURN_LEFT','TURN_RIGHT']:['TURN_RIGHT','TURN_LEFT']):(i%2?['LOOK_UP','LOOK_DOWN']:['LOOK_DOWN','LOOK_UP']);
 const b=trace(st,prof,i+1+(axis==='pitch'?1000:0));if(analyzeSteps(st,b.frames,b.prompts).complete)ok++}return ok/N};

test('حرکت سر: روی گوشی خوب/متوسط/کند حرکت طبیعی (نه کامل و آهسته) پذیرفته می‌شود',()=>{
 for(const k of ['fast','mid','slow'] as const)for(const ax of ['yaw','pitch'] as const){const r=rate(PROFILES[k],ax);assert.ok(r>=0.85,`${k}/${ax}: ${r}`)}});
test('حرکت سر: نویز لندمارک (پرش‌های تک‌فریمی) مرحله را برای همیشه قفل نمی‌کند',()=>{assert.ok(rate(PROFILES.noisy,'yaw')>=0.65);assert.ok(rate(PROFILES.noisy,'pitch')>=0.65)});
test('بازگشت: کاربر دقیقاً به نقطهٔ اول برنمی‌گردد (انحراف ۰٫۰۳) و مرحله گیر نمی‌کند',()=>{
 const st:Step[]=['TURN_LEFT','TURN_RIGHT'];const b=trace(st,{...PROFILES.fast,jit:0.002,pjit:0.002},9);assert.ok(analyzeSteps(st,b.frames,b.prompts).complete)});
test('ضدجعل پس از اصلاح: حرکت‌نکردن، قطع ناگهانی، جهت اشتباه، پاسخ فوق‌سریع هنوز رد می‌شوند',()=>{
 const rnd=prng(3);
 const stt=headFrames(['TURN_LEFT'],{rnd,static:true});assert.ok(!analyzeSteps(['TURN_LEFT'],stt.frames,stt.prompts).complete);
 const tp=headFrames(['TURN_LEFT'],{rnd,teleport:true});assert.equal(analyzeSteps(['TURN_LEFT'],tp.frames,tp.prompts).failed,'ABRUPT_MOTION');
 const h=headFrames(['TURN_RIGHT','TURN_LEFT'],{rnd});assert.equal(analyzeSteps(['TURN_LEFT','TURN_RIGHT'],h.frames,h.prompts).failed,'WRONG_DIRECTION');
 const one=headFrames(['TURN_LEFT'],{rnd});assert.equal(analyzeSteps(['TURN_LEFT'],one.frames,one.prompts.map(p=>({...p,t:p.t+2000}))).failed,'TOO_FAST_REACTION')});
test('پیوستگی: یک پرش تک‌فریمی آشکارساز «پرش ضدجعل» حساب نمی‌شود؛ دو پرش واقعی پیاپی بله',()=>{
 const rnd=prng(4);const h=headFrames(['TURN_LEFT'],{rnd});const f=h.frames.map(x=>({...x}));f[10].yaw+=0.3; // نویز لحظه‌ای
 const c=continuity(f);assert.equal(c.teleports,0);
 const g=h.frames.map(x=>({...x}));for(let i=10;i<g.length;i++)g[i].yaw+=0.3; // جهش دائمی (بریدن ویدئو)
 assert.ok(continuity(g).teleports>=1)});
test('مرحلهٔ دوم: چرخش بی‌توقف از وسط (چپ→راست) پیش‌تر «واکنش فوق‌سریع» حساب می‌شد؛ اکنون فقط مرحلهٔ اول سنجیده می‌شود',()=>{
 const rnd=prng(11);const h=headFrames(['TURN_LEFT','TURN_RIGHT'],{rnd});assert.ok(analyzeSteps(['TURN_LEFT','TURN_RIGHT'],h.frames,h.prompts).complete)});

// ───────── تطبیق سه‌ناحیه‌ای (ظاهر متفاوت = بررسی انسانی، نه رد و قفل) ─────────
const BASE=person(1);
const live=(who:number[],n=4,seed=1)=>Array.from({length:n},(_,i)=>sample(who,seed*100+i));
const aged=(d:number)=>{const r=prng(555);const v=BASE.map(()=>gauss(r));const len=Math.hypot(...v);return BASE.map((x,i)=>x+v[i]/len*d)}; // الگویی با فاصلهٔ d از چهرهٔ پایه
test('همان فرد با ظاهر نزدیک ← ACCEPT؛ ظاهر متفاوت (فاصله ≈۰٫۵۵–۰٫۶) ← GRAY نه رد؛ فرد دیگر ← رد',()=>{
 const near=decideMatchBanded(aged(0.25),live(BASE));assert.ok(near.ok&&near.band==='ACCEPT',JSON.stringify(near));
 const old=decideMatchBanded(aged(0.5),live(BASE));assert.ok(old.ok&&old.band==='GRAY',JSON.stringify(old));
 assert.ok(!decideMatch(aged(0.5),live(BASE)).ok,'منطق قدیمی همین فرد را رد می‌کرد');
 const other=decideMatchBanded(BASE,live(person(77)));assert.ok(!other.ok&&other.reason==='NO_MATCH')});
test('ناحیهٔ خاکستری حد دارد: فاصلهٔ ≥۰٫۷ هنوز رد است؛ فریم‌های تکراری/ناسازگار همچنان رد',()=>{
 assert.ok(!decideMatchBanded(aged(0.8),live(BASE)).ok);
 assert.equal((decideMatchBanded(BASE,[BASE,[...BASE],[...BASE]]) as any).reason,'IDENTICAL_FRAMES');
 assert.ok(!decideMatchBanded(BASE,[...live(BASE,2),...live(person(77),2)]).ok)});
test('گالری: عکس قدیمی + نمونهٔ ظاهر تازه ← همان کاربر دیگر GRAY نیست و ACCEPT می‌شود',()=>{
 const photo=aged(0.5);const now=live(BASE,4,3);
 const without=decideSessionMatchBanded(photo,{FACE:now,YAW:live(BASE,1,4),PITCH:live(BASE,1,5)});assert.ok(without.ok&&without.band==='GRAY',JSON.stringify(without));
 const gallery=[sample(BASE,999,0.012)]; // نمونهٔ تأییدشدهٔ قبلی از ظاهر فعلی
 const withG=decideSessionMatchBanded([photo,...gallery],{FACE:now,YAW:live(BASE,1,4),PITCH:live(BASE,1,5)});assert.ok(withG.ok&&withG.band==='ACCEPT',JSON.stringify(withG))});
test('گالری: الگوی اصلی را فقط می‌توان افزود؛ گالری مهاجم (فرد دیگر) فرد دیگر را ACCEPT نمی‌کند',()=>{
 const other=person(88);assert.ok(!decideSessionMatchBanded([BASE],{FACE:live(other),YAW:live(other,1,2),PITCH:live(other,1,3)}).ok)});

// ───────── سیاست به‌روزرسانی گالری ─────────
const D=1e3*3600*24;
test('gallery-core: افزودن، تازه‌سازی، چرخش، سقف انحراف، فاصلهٔ زمانی، افزونگی',()=>{
 const anchor=BASE;const cand=aged(0.3);let g=parseGallery([]);const t0=Date.UTC(2026,10,1);
 let p=planUpdate(anchor,g,cand,t0);assert.equal(p.action,'ADD');g=p.gallery;
 assert.equal(planUpdate(anchor,g,aged(0.31),t0+3600_000).reason,'TOO_SOON','کمتر از ۱۲ ساعت');
 p=planUpdate(anchor,g,sample(cand,1,0.004),t0+D);assert.equal(p.action,'REFRESH');g=p.gallery;assert.equal(g.length,1);
 for(let i=0;i<4;i++){const c2=sample(aged(0.3+0.04*(i+1)),50+i,0.03);p=planUpdate(anchor,g,c2,t0+(i+2)*D);g=p.gallery;assert.ok(g.length<=GALLERY.max)}
 assert.equal(planUpdate(anchor,g,aged(0.9),t0+30*D).reason,'DRIFT_CAP');
 assert.equal(planUpdate(anchor,[],sample(anchor,5,0.002),t0).reason,'REDUNDANT');
 assert.equal(planUpdate(anchor,g,[1,2,3],t0+40*D).reason,'INVALID');
 for(const e of g)assert.ok(euclid(anchor,e.d)<=GALLERY.driftCap,'هر نمونه نزدیک عکس اصلی می‌ماند')});
test('gallery-core: دادهٔ خراب خوانده نمی‌شود',()=>{assert.deepEqual(parseGallery('x'),[]);assert.deepEqual(parseGallery([{d:[1],at:'x'},null]),[])});

// ───────── جریان کامل سرور ─────────
const T0=1_700_000_000_000;
async function flow(tpl:number[],who:number[],gallery:number[][]=[],seed=1){
 const s=new MemStore();const rnd=prng(seed);const row=s.create('LOGIN',T0,rnd);const steps=JSON.parse(row.steps) as Step[];let now=row.createdAt.getTime();
 const ctx=()=>({...ctxOf(now,tpl,rnd),gallery});const d=(n:number,k:number)=>Array.from({length:n},(_,i)=>sample(who,seed*100+k*10+i));
 const send=async(stage:'FACE'|'YAW'|'PITCH',p:any,ms:number)=>{now+=ms+400;return runStage(s,row.id,stage,p,ctx())};
 const cam={label:'FaceTime HD Camera',width:640,height:480,frameRate:30};
 const face=headFrames([],{rnd,lead:14});const y=headFrames(steps.slice(0,2),{rnd});const p=headFrames(steps.slice(2,4),{rnd});
 const r1:any=await send('FACE',{consent:true,frames:face.frames.map(toRow),descriptors:d(3,0),camera:cam,multiFace:0,clientMs:face.clientMs},face.clientMs);if(!r1.ok)return{stage:'FACE',r:r1};
 const r2:any=await send('YAW',{frames:y.frames.map(toRow),prompts:y.prompts,descriptors:d(1,1),clientMs:y.clientMs},y.clientMs);if(!r2.ok)return{stage:'YAW',r:r2};
 const r3:any=await send('PITCH',{frames:p.frames.map(toRow),prompts:p.prompts,descriptors:d(1,2),clientMs:p.clientMs},p.clientMs);if(!r3.ok)return{stage:'PITCH',r:r3};
 now+=500;return{stage:'FINAL',r:await runFinal(s,row.id,ctx()),s,row}}
test('سرور: عکس ۳×۴ قدیمی (فاصله ≈۰٫۵۵) ← مرحله‌ها رد نمی‌شوند و نتیجه REVIEW است (نه رد، نه قفل)',async()=>{
 const f:any=await flow(aged(0.5),BASE);assert.equal(f.stage,'FINAL',JSON.stringify(f.r));assert.ok(f.r.ok,JSON.stringify(f.r));assert.equal(f.r.outcome,'REVIEW');
 assert.equal(f.r.report.match.band,'GRAY');assert.ok(f.r.report.warnings.includes('FACE_GRAY_ZONE'));assert.equal(f.r.adapt,null,'نتیجهٔ مشکوک هرگز گالری را عوض نمی‌کند')});
test('سرور: همان فرد با گالری ← ACCEPT و نمونهٔ تطبیقی برای گالری برمی‌گردد',async()=>{
 const f:any=await flow(aged(0.5),BASE,[sample(BASE,999,0.012)]);assert.equal(f.stage,'FINAL',JSON.stringify(f.r));assert.equal(f.r.outcome,'ACCEPT');assert.ok(Array.isArray(f.r.adapt)&&f.r.adapt.length===128);
 assert.ok(!/\"descriptors\"/.test(JSON.stringify(f.r.report)))});
test('سرور: ورود ACCEPT معمولی هنوز ACCEPT است و فرد دیگر همچنان رد می‌شود',async()=>{
 const ok:any=await flow(BASE,BASE,[],2);assert.equal(ok.r.outcome,'ACCEPT');
 const no:any=await flow(BASE,person(77),[],3);assert.equal(no.stage,'FACE');assert.equal(no.r.ok,false);assert.equal(no.r.code,'FACE_MISMATCH')});
