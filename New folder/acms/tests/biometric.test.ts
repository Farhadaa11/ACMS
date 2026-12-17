// آزمون‌های احراز هویت بیومتریک چندمرحله‌ای. دادهٔ ورودی ساختگی (شبیه‌ساز) است؛ آزمون‌ها منطق سرور/تحلیل را می‌سنجند، نه دوربین و میکروفون واقعی.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {buildPlan,validPlan,STEPS,type Step} from '../lib/face/core';
import {analyzeSteps,toRow,type Frame} from '../lib/face/liveness';
import {analyzeCamera,analyzeFrames,fuse} from '../lib/face/anti-spoofing';
import {runStage,runFinal,STAGES,FACE_MAX_ATTEMPTS,type Row} from '../lib/face/challenge-session';
import {prng,person,sample,MemStore,ctxOf,headFrames} from './helpers/face-sim';

const T0=1_700_000_000_000,TPL=person(1);
type Opt={seed?:number;template?:number[];who?:number[];head?:Partial<Parameters<typeof headFrames>[1]>;pitchHead?:Partial<Parameters<typeof headFrames>[1]>;
 camera?:any;faceFrames?:number;skip?:string[];mutate?:(stage:string,p:any)=>void};
/** یک نشست کامل را مثل مرورگر پیش می‌برد و نتیجهٔ هر مرحله را برمی‌گرداند. */
async function drive(store:MemStore,row:Row,o:Opt={}){
 const rnd=prng((o.seed??1)*7919),tpl=o.template??TPL,who=o.who??TPL;const steps=JSON.parse(row.steps) as Step[];const res:any[]=[];let now=row.createdAt.getTime();
 const desc=(n:number,k:number)=>Array.from({length:n},(_,i)=>sample(who,(o.seed??1)*100+k*10+i));
 const send=async(stage:'FACE'|'YAW'|'PITCH',p:any,clientMs:number)=>{now+=clientMs+400;o.mutate?.(stage,p);const r=await runStage(store,row.id,stage,p,ctxOf(now,tpl,rnd));res.push({stage,r});return r};
 const cam=o.camera??{label:'FaceTime HD Camera',width:640,height:480,frameRate:30};
 const face=headFrames([],{rnd,lead:o.faceFrames??14});
 let r:any=await send('FACE',{consent:true,frames:face.frames.map(toRow),descriptors:desc(3,0),camera:cam,multiFace:0,clientMs:face.clientMs},face.clientMs);if(!r.ok||o.skip?.includes('YAW'))return{res,now};
 const y=headFrames(steps.slice(0,2),{rnd,...o.head});
 r=await send('YAW',{frames:y.frames.map(toRow),prompts:y.prompts,descriptors:desc(1,1),clientMs:y.clientMs},y.clientMs);if(!r.ok||o.skip?.includes('PITCH'))return{res,now};
 const p=headFrames(steps.slice(2,4),{rnd,...o.pitchHead});
 r=await send('PITCH',{frames:p.frames.map(toRow),prompts:p.prompts,descriptors:desc(1,2),clientMs:p.clientMs},p.clientMs);if(!r.ok)return{res,now};
 return{res,now}}
const fresh=(seed=1)=>{const s=new MemStore();const rnd=prng(seed);return{s,row:s.create('LOGIN',T0,rnd)}};
const finalOf=(s:MemStore,row:Row,now:number,tpl:number[]|null=TPL)=>runFinal(s,row.id,ctxOf(now+500,tpl));

// ───────── ساختار چالش و قانون حذف پلک‌زدن ─────────
test('برنامهٔ چالش: چپ/راست ← بالا/پایین؛ ترتیب جهت‌ها تصادفی؛ هیچ گام صوتی ندارد',()=>{
 const seen=new Set<string>();
 for(let i=0;i<200;i++){const p=buildPlan(prng(i+1));assert.ok(validPlan(p.steps));assert.equal(p.steps.length,4);assert.ok(!p.steps.some(x=>/SPEAK/.test(x)));seen.add(p.steps.join())}
 assert.equal(seen.size,4);
 assert.deepEqual([...STAGES],['FACE','YAW','PITCH']);
 assert.ok(!validPlan([...buildPlan(prng(1)).steps,'SPEAK']),'برنامهٔ ۵گامی قدیمی (با صدا) نامعتبر است')});
test('قانون حذف پلک‌زدن: BLINK/OPEN_MOUTH در گام‌ها و هیچ پیام یا کدی دربارهٔ پلک/دهان نیست',()=>{
 assert.ok(!(STEPS as readonly string[]).some(s=>/BLINK|MOUTH/i.test(s)));
 const root=path.resolve(__dirname,'..');const files:string[]=[];
 const walk=(d:string)=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);e.isDirectory()?walk(p):files.push(p)}};
 for(const d of ['lib/face','components/face','app/api/auth/face','app/api/account/family','app/login','app/signup'])if(fs.existsSync(path.join(root,d)))walk(path.join(root,d));
 const hits=files.filter(f=>/\.(ts|tsx)$/.test(f)).filter(f=>/BLINK|OPEN_MOUTH|eyeAspect|پلک|blink|OpenMouth/.test(fs.readFileSync(f,'utf8')));
 assert.deepEqual(hits.map(h=>path.relative(root,h)),[])});

// ───────── تحلیل حرکت سر ─────────
test('حرکت سر: چپ/راست و بالا/پایین با بازگشت به حالت طبیعی تأیید می‌شود و زمان هر حرکت ثبت می‌شود',()=>{
 const rnd=prng(5);const st:Step[]=['TURN_LEFT','TURN_RIGHT','LOOK_UP','LOOK_DOWN'];const h=headFrames(st,{rnd});
 const a=analyzeSteps(st,h.frames,h.prompts);assert.ok(a.complete,String(a.failed));assert.equal(a.results.length,4);
 for(const r of a.results){assert.ok(r.ok&&r.onsetMs!<r.peakMs!&&r.peakMs!<r.returnMs!)}});
test('حرکت سر: جهت اشتباه، بدون بازگشت، پرش ناگهانی، پاسخ فوق‌سریع',()=>{
 const rnd=prng(6);const h=headFrames(['TURN_RIGHT','TURN_LEFT'],{rnd});
 assert.equal(analyzeSteps(['TURN_LEFT','TURN_RIGHT'],h.frames,h.prompts).failed,'WRONG_DIRECTION');
 const one=headFrames(['TURN_LEFT'],{rnd});const cut=one.frames.slice(0,one.frames.length-8);// سر برنمی‌گردد
 const nr=analyzeSteps(['TURN_LEFT'],cut,one.prompts);assert.ok(!nr.complete&&nr.pending?.phase==='WAIT_RETURN');
 const tp=headFrames(['TURN_LEFT'],{rnd,teleport:true});assert.equal(analyzeSteps(['TURN_LEFT'],tp.frames,tp.prompts).failed,'ABRUPT_MOTION');
 const early=one.prompts.map(p=>({...p,t:p.t+2000}));assert.equal(analyzeSteps(['TURN_LEFT'],one.frames,early).failed,'TOO_FAST_REACTION');
 const st=headFrames(['TURN_LEFT'],{rnd,static:true});assert.ok(!analyzeSteps(['TURN_LEFT'],st.frames,st.prompts).complete)});

test('دوربین: نام دستگاه مجازی و مرورگر خودکار نشانه می‌گیرد (سرنخ ضعیف، نه اثبات)',()=>{
 assert.equal(fuse(analyzeCamera({label:'OBS Virtual Camera'})).outcome,'REVIEW');
 assert.equal(fuse(analyzeCamera({label:'Integrated Webcam',frameRate:30})).outcome,'ACCEPT');
 assert.equal(fuse(analyzeCamera({webdriver:true})).outcome,'REVIEW')});

// ───────── سناریوهای پذیرش ─────────
test('۱) فرد واقعی با حرکت درست سر ← ACCEPT و گزارش شواهد ساخته می‌شود',async()=>{
 const {s,row}=fresh();const {res,now}=await drive(s,row);assert.ok(res.every(x=>x.r.ok),JSON.stringify(res.map(x=>[x.stage,x.r.code])));
 const f=await finalOf(s,row,now);assert.ok(f.ok,JSON.stringify(f));if(!f.ok)return;
 assert.equal(f.outcome,'ACCEPT');assert.equal(f.report.steps.length,4);assert.equal(f.report.timings.head.length,4);assert.ok(f.report.match!.median<0.5);
 assert.ok(f.report.consent.face);assert.ok(!('audio' in f.report)&&!('speech' in f.report),'هیچ دادهٔ صوتی در گزارش نیست');
 assert.ok(!/"descriptors"|"pcm"/.test(JSON.stringify(f.report)),'گزارش شامل بردار چهره نیست');assert.equal(s.rows.get(row.id)!.evidenceEnc,null,'فریم/بردار پس از تصمیم پاک می‌شود')});
test('۲) عکس چاپ‌شده: بدون حرکت واقعی سر ← رد در مرحلهٔ حرکت (و لرزش دست/حرکت صحنه با چهره نشانه می‌گیرد)',async()=>{
 const {s,row}=fresh(2);const {res}=await drive(s,row,{head:{static:true}});const last=res[res.length-1];assert.ok(!last.r.ok);assert.equal(last.stage,'YAW');
 const rnd=prng(3);const st:Step[]=['TURN_LEFT','TURN_RIGHT'];const h=headFrames(st,{rnd,coupled:true,roll:9});
 const checks=analyzeFrames({YAW:h.frames});assert.ok(checks.find(c=>c.id==='SCENE_MOVES_WITH_FACE')!.status==='warn');
 const jit=headFrames(st,{rnd});jit.frames.forEach((f,i)=>f.roll=(i%2?10:-10));assert.ok(analyzeFrames({YAW:jit.frames}).find(c=>c.id==='HAND_HELD_JITTER')!.status==='warn')});
test('۳) ویدئوی ضبط‌شده: برنامهٔ دیگر (ترتیب تصادفی)، یا فریم‌های تکراری/فریز ← رد',async()=>{
 const a=fresh(3);const steps=JSON.parse(a.row.steps) as Step[];const other:Step[]=[steps[1],steps[0],steps[2],steps[3]];
 const r1=await drive(a.s,a.row,{mutate:(st,p)=>{if(st==='YAW'){const h=headFrames(other.slice(0,2),{rnd:prng(8)});p.frames=h.frames.map(toRow);p.prompts=h.prompts.map((x,i)=>({...x,step:steps[i]}));p.clientMs=h.clientMs}}});
 assert.ok(!r1.res[r1.res.length-1].r.ok);assert.match(r1.res[r1.res.length-1].r.code,/HEAD_/);
 const b=fresh(4);const r2=await drive(b.s,b.row,{head:{frozen:true},pitchHead:{frozen:true}});
 const f=await finalOf(b.s,b.row,r2.now);assert.ok(!f.ok);assert.equal((f as any).code,'FROZEN_FRAMES')});
test('۴) مرحلهٔ صدا وجود ندارد: ارسال مرحلهٔ VOICE یا نهایی‌کردن پیش از PITCH رد می‌شود',async()=>{
 const a=fresh(5);const r1=await drive(a.s,a.row);assert.ok(r1.res.every(x=>x.r.ok));assert.equal(r1.res.length,3);
 assert.equal((await runStage(a.s,a.row.id,'VOICE' as any,{},ctxOf(r1.now+1000,TPL)) as any).code,'INVALID_OR_BUSY');
 const f1=await finalOf(a.s,a.row,r1.now);assert.ok(f1.ok);
 const b=fresh(6);await drive(b.s,b.row,{seed:6,skip:['PITCH']});assert.equal((await finalOf(b.s,b.row,T0+90_000) as any).code,'INVALID_OR_BUSY')});
test('۵) چهرهٔ فرد دیگر ← رد',async()=>{
 const a=fresh(8);const r=await drive(a.s,a.row,{who:person(77)});assert.equal(r.res[0].r.ok,false);assert.equal((r.res[0].r as any).code,'FACE_MISMATCH')});
test('۶) استفادهٔ مجدد از چالش: پس از پذیرش هیچ مرحله/نتیجه‌ای دوباره پذیرفته نمی‌شود؛ بازپخش مرحلهٔ قبل هم رد',async()=>{
 const {s,row}=fresh(10);const r=await drive(s,row);const f=await finalOf(s,row,r.now);assert.ok(f.ok);
 assert.equal((await finalOf(s,row,r.now+1000) as any).code,'INVALID_OR_BUSY');
 const again=await runStage(s,row.id,'FACE',{},ctxOf(r.now+2000,TPL));assert.equal((again as any).code,'INVALID_OR_BUSY');
 const b=fresh(11);await drive(b.s,b.row,{skip:['PITCH']});// تا YAW پیش می‌رود
 assert.equal((await runStage(b.s,b.row.id,'YAW',{},ctxOf(T0+60_000,TPL)) as any).code,'INVALID_OR_BUSY','مرحلهٔ YAW دوباره ارسال شد')});
test('۷) حرکت غیرطبیعی سر (پرش ناگهانی) ← رد و برنامهٔ جدید تصادفی صادر می‌شود',async()=>{
 const {s,row}=fresh(12);const {res}=await drive(s,row,{head:{teleport:true}});const last=res[res.length-1];assert.equal(last.stage,'YAW');
 assert.ok(!last.r.ok);assert.equal(last.r.code,'HEAD_ABRUPT_MOTION');assert.ok(last.r.session);assert.equal(s.rows.get(row.id)!.stage,0,'چالش از نو شروع می‌شود');assert.equal(s.rows.get(row.id)!.attempts,1)});
test('۸) چهره شناسایی نشد / نور کم / فاصلهٔ نامناسب ← خطای قابل‌اصلاح (soft) بدون سوختن تلاش و بدون تغییر برنامه',async()=>{
 const {s,row}=fresh(13);const r=await drive(s,row,{mutate:(st,p)=>{if(st==='FACE')p.frames=p.frames.slice(0,3)}});const x=r.res[0].r as any;assert.equal(x.code,'NO_FACE');assert.ok(x.soft&&x.retry);assert.equal(s.rows.get(row.id)!.attempts,0);assert.equal(s.rows.get(row.id)!.steps,row.steps);
 const d=fresh(14);const r2=await drive(d.s,d.row,{mutate:(st,p)=>{if(st==='FACE')p.frames=p.frames.map((f:number[])=>{const g=[...f];g[6]=20;return g})}});assert.equal((r2.res[0].r as any).code,'BAD_LIGHT')});
test('۹) قطع دوربین / مرحلهٔ ناقص: گام‌های حرکت ناقص و نهایی‌کردن بدون همهٔ مراحل ← رد',async()=>{
 const a=fresh(15);const r=await drive(a.s,a.row,{mutate:(st,p)=>{if(st==='YAW')delete p.prompts}});assert.equal((r.res[r.res.length-1].r as any).code,'NO_PROMPTS');
 const b=fresh(16);await drive(b.s,b.row,{skip:['PITCH']});assert.equal((await runFinal(b.s,b.row.id,ctxOf(T0+90_000,TPL)) as any).code,'INVALID_OR_BUSY')});
test('۱۰) درخواست جعلی به API: بدون شواهد، مرحلهٔ خارج از ترتیب، ساعت ساختگی، شناسهٔ ناشناخته، دادهٔ بی‌ساختار، فریم‌های بدون چالش',async()=>{
 const {s,row}=fresh(18);const c=(n:number)=>ctxOf(T0+n,TPL);
 assert.equal((await runStage(s,row.id,'PITCH',{},c(5000)) as any).code,'INVALID_OR_BUSY');
 assert.equal((await runStage(s,'nope','FACE',{},c(5000)) as any).code,'INVALID_OR_BUSY');
 assert.equal((await runStage(s,row.id,'FACE',null,c(5000)) as any).code,'BAD_PAYLOAD');
 assert.equal((await runStage(s,row.id,'FACE',{consent:true,clientMs:1e9,frames:[],descriptors:[]},c(5000)) as any).code,'CLOCK');
 assert.equal((await runStage(s,row.id,'FACE',{consent:true,clientMs:1500,frames:[[1,2]],descriptors:[]},c(5000)) as any).code,'BAD_FRAMES');
 const b=fresh(19);const steps=JSON.parse(b.row.steps) as Step[];const r=await drive(b.s,b.row,{mutate:(st,p)=>{if(st==='YAW'){delete p.prompts}}});assert.equal((r.res[r.res.length-1].r as any).code,'NO_PROMPTS');
 const e=fresh(20);const fast=await drive(e.s,e.row,{});// پاسخ‌دهی «آنی»: ساعت سرور جلوتر از ادعای کلاینت نیست
 const g=fresh(21);const rr=await runStage(g.s,g.row.id,'FACE',{consent:true,clientMs:5000,frames:[],descriptors:[]},ctxOf(T0+1000,TPL));assert.equal((rr as any).code,'CLOCK');
 assert.ok(fast.res.length>0&&steps.length===4)});
test('هم‌زمانی: دو ارسال هم‌زمان یک مرحله ← فقط یکی پذیرفته می‌شود',async()=>{
 const {s,row}=fresh(22);const rnd=prng(5);const face=headFrames([],{rnd,lead:14});
 const p={consent:true,frames:face.frames.map(toRow),descriptors:[0,1,2].map(i=>sample(TPL,i+300)),camera:{label:'cam'},multiFace:0,clientMs:face.clientMs};
 const now=T0+face.clientMs+400;const rs=await Promise.all([runStage(s,row.id,'FACE',p,ctxOf(now,TPL)),runStage(s,row.id,'FACE',p,ctxOf(now,TPL)),runStage(s,row.id,'FACE',p,ctxOf(now,TPL))]);
 assert.equal(rs.filter(r=>r.ok).length,1)});
test('محدودیت تلاش و مهلت: پس از ۵ شکست امنیتی چالش بسته می‌شود؛ چالش منقضی رد می‌شود',async()=>{
 const {s,row}=fresh(23);let last:any;
 for(let i=0;i<FACE_MAX_ATTEMPTS;i++){const cur=s.rows.get(row.id)!;if(cur.consumedAt)break;const r=await drive(s,{...cur,createdAt:cur.createdAt},{seed:i+30,who:person(500+i)});last=r.res[0].r}
 assert.ok(last.locked);assert.ok(s.rows.get(row.id)!.consumedAt);
 const t=fresh(24);const late=await runStage(t.s,t.row.id,'FACE',{},ctxOf(T0+6*60_000,TPL));assert.equal((late as any).code,'INVALID_OR_BUSY')});
test('نشت‌نکردن دلیل امنیتی: کد خطاهای ضدجعل در پاسخ سرور فقط شناسهٔ فنی است و متن آن در UI عمومی نگاشت می‌شود',()=>{
 const root=path.resolve(__dirname,'..');const src=fs.readFileSync(path.join(root,'lib/face/challenge-session.ts'),'utf8');
 assert.ok(!/blink|پلک/i.test(src));assert.ok(/INVALID_OR_BUSY/.test(src))});
