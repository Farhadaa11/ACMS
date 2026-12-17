import test from 'node:test';import assert from 'node:assert/strict';
import {assessFrames,captureAttempts,HINT_FA,QUALITY} from '../lib/face/quality';
import {settleOpen,stopStream} from '../lib/face/camera';
import {BIOMETRIC} from '../lib/i18n/dict-biometric';
import type {Frame} from '../lib/face/liveness';
const F=(o:Partial<Frame>={}):Frame=>({t:0,yaw:.5,pitch:.5,roll:0,w:.4,mar:.1,lum:120,sharp:4,diff:1,bg:.5,fc:.5,...o});
const N=(n:number,o:Partial<Frame>={})=>Array.from({length:n},(_,i)=>F({t:i*100,...o}));
const fakeStream=()=>{let stopped=0;return{s:{getTracks:()=>[{stop:()=>{stopped++}},{stop:()=>{stopped++}}]},stopped:()=>stopped}};

test('کیفیت: تصویر سالم OK؛ کمتر از حداقل فریم همیشه OK (هشدار زودهنگام نمی‌دهیم)',()=>{
 assert.equal(assessFrames(N(8)),'OK');assert.equal(assessFrames(N(2,{lum:10})),'OK')});
test('کیفیت: تاریک، پرنور و تار',()=>{
 assert.equal(assessFrames(N(8,{lum:40})),'TOO_DARK');assert.equal(assessFrames(N(8,{lum:230})),'TOO_BRIGHT');assert.equal(assessFrames(N(8,{sharp:0.3})),'BLURRY')});
test('کیفیت: اولویت تاریک بر تار؛ یک فریم پرت پیام را نمی‌اندازد (میانه)',()=>{
 assert.equal(assessFrames(N(8,{lum:40,sharp:0.1})),'TOO_DARK');
 const fs=N(8);fs[7]=F({t:700,lum:5});assert.equal(assessFrames(fs),'OK')});
test('کیفیت: هشدار نور پیش از آستانهٔ رد سرور (۴۵/۲۱۵) شروع می‌شود',()=>{
 assert.ok(QUALITY.darkBelow>45&&QUALITY.brightAbove<215)});
test('captureAttempts: دستگاه معمولی ۷۲۰p سپس ۴۸۰p سپس ساده؛ ضعیف از ۴۸۰p',()=>{
 const a=captureAttempts({}).map(c=>(c.video as any));
 assert.equal(a[0].width.ideal,1280);assert.equal(a[1].width.ideal,640);assert.equal(a[0].facingMode,'user');assert.equal(a.at(-1),true);
 const low=captureAttempts({lowEnd:true}).map(c=>(c.video as any));assert.equal(low[0].width.ideal,640);
 assert.ok(captureAttempts({}).every(c=>c.audio===false))});
test('captureAttempts: دوربین عقب و شناسهٔ دستگاه؛ با deviceId هرگز به «هر دوربین» برنمی‌گردد',()=>{
 assert.equal((captureAttempts({facing:'environment'})[0].video as any).facingMode,'environment');
 const d=captureAttempts({deviceId:'abc'});assert.ok(d.every(c=>(c.video as any).deviceId?.exact==='abc'))});
test('settleOpen: شکست بارگذاری مدل پس از باز شدن دوربین، جریان را می‌بندد (نشت)',async()=>{
 const c=fakeStream();await assert.rejects(settleOpen(Promise.resolve(c.s),Promise.reject(new Error('model'))),/model/);assert.equal(c.stopped(),2)});
test('settleOpen: شکست دوربین، خطای دوربین را برمی‌گرداند و موفقیت هر دو مقدار را',async()=>{
 await assert.rejects(settleOpen(Promise.reject(new Error('cam')),Promise.resolve(1)),/cam/);
 const c=fakeStream();const [f,s]=await settleOpen(Promise.resolve(c.s),Promise.resolve('fa'));assert.equal(f,'fa');assert.equal(s,c.s);assert.equal(c.stopped(),0)});
test('stopStream: ترک‌ها بسته و ویدئو رها می‌شود؛ null بی‌خطر است',()=>{
 const c=fakeStream();const v:any={pause(){},srcObject:{}};stopStream(c.s as any,v);assert.equal(c.stopped(),2);assert.equal(v.srcObject,null);stopStream(null,null)});
test('همهٔ پیام‌های راهنما ترجمهٔ پشتو و انگلیسی دارند',()=>{
 for(const m of Object.values(HINT_FA)){const e=BIOMETRIC[m];assert.ok(e?.ps&&e?.en,m)}});
