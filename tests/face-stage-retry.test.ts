// رگرسیون: پس از «خطای قابل‌اصلاح» در مرحلهٔ چرخش سر، ساعت مرحله باید از لحظهٔ همان خطا دوباره شروع شود.
// پیش‌تر ساعت از پایان مرحلهٔ قبل حساب می‌شد؛ پس چند تلاش ناموفق/خواندن پیام باعث STAGE_TIMEOUT (شکست سخت + سوختن تلاش) می‌شد.
import test from 'node:test';import assert from 'node:assert/strict';
import {toRow} from '../lib/face/liveness';
import {runStage,FACE_MAX_ATTEMPTS,STAGE_MAX_MS,type Row} from '../lib/face/challenge-session';
import {prng,person,sample,MemStore,ctxOf,headFrames} from './helpers/face-sim';
import type {Step} from '../lib/face/core';

const T0=1_700_000_000_000,TPL=person(1);
const desc=(n:number,k:number)=>Array.from({length:n},(_,i)=>sample(TPL,k*10+i));
const cam={label:'FaceTime HD Camera',width:640,height:480,frameRate:30};
async function faceOk(s:MemStore,row:Row,rnd:()=>number){
 const f=headFrames([],{rnd,lead:14});const now=T0+f.clientMs+400;
 const r=await runStage(s,row.id,'FACE',{consent:true,frames:f.frames.map(toRow),descriptors:desc(3,0),camera:cam,multiFace:0,clientMs:f.clientMs},ctxOf(now,TPL,rnd));
 assert.ok((r as any).ok,JSON.stringify(r));return now}
const yawPayload=(steps:Step[],rnd:()=>number,still=false)=>{const y=headFrames(steps.slice(0,2),{rnd,static:still});
 return{p:{frames:y.frames.map(toRow),prompts:y.prompts,descriptors:desc(1,1),clientMs:y.clientMs},ms:y.clientMs}};

test('YAW: خطای قابل‌اصلاح + مکث طولانی کاربر ← تلاش بعدی هنوز معتبر است (STAGE_TIMEOUT نمی‌شود)',async()=>{
 const rnd=prng(5),s=new MemStore(),row=s.create('LOGIN',T0,rnd);const steps=JSON.parse(row.steps) as Step[];
 let now=await faceOk(s,row,rnd);
 const bad=yawPayload(steps,rnd,true);now+=bad.ms+400;
 const f1:any=await runStage(s,row.id,'YAW',bad.p,ctxOf(now,TPL,rnd));
 assert.equal(f1.ok,false);assert.equal(f1.soft,true,'خطای حرکت‌نکردن باید قابل‌اصلاح باشد: '+f1.code);
 now+=STAGE_MAX_MS+30_000; // کاربر پیام را می‌خواند/دوربین را جابه‌جا می‌کند (> ۲ دقیقه از پایان FACE)
 const good=yawPayload(steps,rnd);now+=good.ms+400;
 const r:any=await runStage(s,row.id,'YAW',good.p,ctxOf(now,TPL,rnd));
 assert.equal(r.ok,true,'باید پذیرفته شود؛ کد='+r.code);
 assert.equal(s.rows.get(row.id)!.attempts,0,'هیچ تلاشی نباید سوخته باشد')});

test('YAW: چندین خطای قابل‌اصلاح پشت‌سرهم هرگز تلاش را نمی‌سوزاند و بعد از اصلاح موفق می‌شود',async()=>{
 const rnd=prng(6),s=new MemStore(),row=s.create('LOGIN',T0,rnd);const steps=JSON.parse(row.steps) as Step[];
 let now=await faceOk(s,row,rnd);
 for(let i=0;i<4;i++){const b=yawPayload(steps,rnd,true);now+=b.ms+400+60_000;const f:any=await runStage(s,row.id,'YAW',b.p,ctxOf(now,TPL,rnd));assert.equal(f.soft,true,f.code)}
 assert.equal(s.rows.get(row.id)!.attempts,0);
 const g=yawPayload(steps,rnd);now+=g.ms+400;const r:any=await runStage(s,row.id,'YAW',g.p,ctxOf(now,TPL,rnd));assert.equal(r.ok,true,r.code)});

test('امنیت: مهلت واقعی هنوز برقرار است؛ بدون خطای قبلی، تأخیر > سقف مرحله همچنان STAGE_TIMEOUT است',async()=>{
 const rnd=prng(7),s=new MemStore(),row=s.create('LOGIN',T0,rnd);const steps=JSON.parse(row.steps) as Step[];
 let now=await faceOk(s,row,rnd);const g=yawPayload(steps,rnd);now+=STAGE_MAX_MS+30_000;
 const r:any=await runStage(s,row.id,'YAW',g.p,ctxOf(now,TPL,rnd));assert.equal(r.ok,false);assert.equal(r.code,'STAGE_TIMEOUT')});

test('امنیت: سقف تعداد خطای قابل‌اصلاح (SOFT_MAX) هنوز به شکست سخت تبدیل می‌شود',async()=>{
 const rnd=prng(8),s=new MemStore(),row=s.create('LOGIN',T0,rnd);const steps=JSON.parse(row.steps) as Step[];
 let now=await faceOk(s,row,rnd);let last:any;
 for(let i=0;i<8;i++){const b=yawPayload(steps,rnd,true);now+=b.ms+400;last=await runStage(s,row.id,'YAW',b.p,ctxOf(now,TPL,rnd))}
 assert.equal(last.soft,false);assert.ok(s.rows.get(row.id)!.attempts>=1&&s.rows.get(row.id)!.attempts<=FACE_MAX_ATTEMPTS)});

async function faceStage(s:MemStore,row:Row,rnd:()=>number,descriptors:number[][],template:number[]){
 const f=headFrames([],{rnd,lead:14});const now=T0+f.clientMs+400;
 return runStage(s,row.id,'FACE',{consent:true,frames:f.frames.map(toRow),descriptors,camera:cam,multiFace:0,clientMs:f.clientMs},ctxOf(now,template,rnd))}

test('خطای فنی الگوی چهره (BAD_TEMPLATE) ← PROCESSING_ERROR نرم است، تلاش نمی‌سوزاند و «عدم تطابق» نیست',async()=>{
 const rnd=prng(21),s=new MemStore(),row=s.create('LOGIN',T0,rnd);
 const r:any=await faceStage(s,row,rnd,desc(3,0),Array(128).fill(0));
 assert.equal(r.ok,false);assert.equal(r.code,'PROCESSING_ERROR');assert.equal(r.soft,true);
 assert.equal(s.rows.get(row.id)!.attempts,0,'نباید تلاشی سوخته شود')});

test('نمونه‌های ناهمگون (INCONSISTENT) ← خطای کیفیت نرم است، نه رد هویت',async()=>{
 const rnd=prng(22),s=new MemStore(),row=s.create('LOGIN',T0,rnd);const other=person(9);
 const mixed=[sample(TPL,0),sample(other,1),sample(TPL,2)];
 const r:any=await faceStage(s,row,rnd,mixed,TPL);
 assert.equal(r.ok,false);assert.equal(r.code,'FACE_INCONSISTENT');assert.equal(r.soft,true);
 assert.equal(s.rows.get(row.id)!.attempts,0)});

test('فرد دیگر (NO_MATCH واقعی) ← FACE_MISMATCH سخت است و تلاش را می‌سوزاند',async()=>{
 const rnd=prng(23),s=new MemStore(),row=s.create('LOGIN',T0,rnd);const other=person(9);
 const r:any=await faceStage(s,row,rnd,Array.from({length:3},(_,i)=>sample(other,100+i)),TPL);
 assert.equal(r.ok,false);assert.equal(r.code,'FACE_MISMATCH');assert.equal(r.soft,false);
 assert.ok(s.rows.get(row.id)!.attempts>=1,'باید یک تلاش سوخته شود')});
