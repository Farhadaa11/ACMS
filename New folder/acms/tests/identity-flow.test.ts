import test from 'node:test';import assert from 'node:assert/strict';
import {parseTd3,checkDigit,expiryStatus} from '../lib/identity/mrz';
import {stepsFor,docTypesFor,referenceFrom,nextStep,docFaceDecision,laplacianVariance,brightnessStats,scanIssues} from '../lib/identity/flow-core';

// نمونهٔ رسمی ICAO 9303 (UTO / Eriksson)
const L1='P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<';
const L2='L898902C36UTO7408122F1204159ZE184226B<<<<<10';
const NOW=new Date('2026-11-14T00:00:00Z');

test('MRZ: نمونهٔ رسمی ICAO معتبر است و فیلدها درست استخراج می‌شوند',()=>{
 const r=parseTd3([L1,L2],NOW);assert.equal(r.ok,true,r.errors.join());
 assert.equal(r.docNumber,'L898902C3');assert.equal(r.birthDate,'1974-08-12');assert.equal(r.expiryDate,'2012-04-15');assert.equal(r.surname,'ERIKSSON');assert.equal(r.givenNames,'ANNA MARIA');assert.equal(r.sex,'F')});
test('MRZ: ورودی تک‌رشته‌ای با فاصلهٔ اضافی و حروف کوچک هم خوانده می‌شود',()=>{assert.equal(parseTd3((L1+'\n '+L2.toLowerCase()+' '),NOW).ok,true)});
test('MRZ: تغییر یک رقم، رقم کنترلی را می‌شکند (شمارهٔ پاسپورت و تاریخ)',()=>{
 const a=parseTd3([L1,'L898902C4'+L2.slice(9)],NOW);assert.equal(a.ok,false);assert.ok(a.errors.includes('MRZ_NUMBER_CHECK'));
 const b=parseTd3([L1,L2.slice(0,21)+'1204169'+L2.slice(28)],NOW);assert.equal(b.ok,false);assert.ok(b.errors.includes('MRZ_EXPIRY_CHECK'))});
test('MRZ: اصلاح خطای رایج OCR (O به‌جای 0 در بخش عددی) پذیرفته می‌شود',()=>{
 const noisy=L2.slice(0,13)+'74O812'+L2.slice(19);assert.equal(parseTd3([L1,noisy],NOW).ok,true)});
test('MRZ: طول اشتباه و خط کم رد می‌شود؛ مدرک غیرپاسپورت رد می‌شود',()=>{
 assert.equal(parseTd3([L1],NOW).ok,false);assert.equal(parseTd3([L1,L2.slice(0,40)],NOW).errors[0],'MRZ_LENGTH');
 assert.ok(parseTd3(['I'+L1.slice(1),L2],NOW).errors.includes('MRZ_NOT_PASSPORT'))});
test('MRZ: رقم کنترل ICAO',()=>{assert.equal(checkDigit('520727'),3);assert.equal(checkDigit('L898902C3'),6)});
test('انقضا: منقضی / نزدیک / معتبر / نامشخص',()=>{
 assert.equal(expiryStatus('2012-04-15',NOW),'EXPIRED');assert.equal(expiryStatus('2027-01-01',NOW),'EXPIRING');assert.equal(expiryStatus('2031-01-01',NOW),'VALID');assert.equal(expiryStatus(undefined,NOW),'MISSING');assert.equal(expiryStatus('xx',NOW),'MISSING')});

test('ترتیب مراحل: افغان = عکس ۳×۴ ← مدرک ← چهره؛ غیرافغان = پاسپورت ← چهره',()=>{
 assert.deepEqual(stepsFor('AFGHAN'),['PHOTO','DOCUMENT','FACE']);assert.deepEqual(stepsFor('NON_AFGHAN'),['DOCUMENT','FACE']);assert.deepEqual(stepsFor(null),[]);
 assert.deepEqual(docTypesFor('AFGHAN'),['TAZKIRA','PASSPORT','AMAYESH']);assert.deepEqual(docTypesFor('NON_AFGHAN'),['PASSPORT']);
 assert.equal(referenceFrom('AFGHAN'),'PHOTO');assert.equal(referenceFrom('NON_AFGHAN'),'DOCUMENT');
 assert.equal(nextStep('AFGHAN',[]),'PHOTO');assert.equal(nextStep('AFGHAN',['PHOTO']),'DOCUMENT');assert.equal(nextStep('AFGHAN',['PHOTO','DOCUMENT']),'FACE');assert.equal(nextStep('AFGHAN',['PHOTO','DOCUMENT','FACE']),null);
 assert.equal(nextStep('NON_AFGHAN',[]),'DOCUMENT')});

const vec=(f:(i:number)=>number)=>Array.from({length:128},(_,i)=>f(i));
test('تطبیق عکس مدرک با عکس ۳×۴: یکسان=MATCH، متوسط=REVIEW، متفاوت=MISMATCH، نامعتبر=INVALID',()=>{
 const a=vec(i=>Math.sin(i)*0.1);
 assert.equal(docFaceDecision(a,a).decision,'MATCH');
 const near=a.map((x,i)=>x+(i%2?0.05:-0.05));// فاصله ≈ 0.57
 assert.equal(docFaceDecision(a,near).decision,'REVIEW');
 const far=a.map(x=>x+0.1);// ≈ 1.13
 assert.equal(docFaceDecision(a,far).decision,'MISMATCH');
 assert.equal(docFaceDecision(a,[1,2,3]).decision,'INVALID');assert.equal(docFaceDecision(null,a).decision,'INVALID');
 assert.equal(docFaceDecision(a,vec(()=>NaN)).decision,'INVALID')});

test('کیفیت اسکن: تصویر تار، تاریک، انعکاس و کوچک تشخیص داده می‌شود',()=>{
 const w=64,h=64;const flat=new Uint8Array(w*h).fill(128);const sharp=new Uint8Array(w*h).map((_,i)=>((i%w)+Math.floor(i/w))%2?230:20);
 assert.ok(laplacianVariance(flat,w,h)<1);assert.ok(laplacianVariance(sharp,w,h)>1000);
 assert.deepEqual(scanIssues({w:1200,h:900,lap:300,mean:130,glare:0}),[]);
 assert.deepEqual(scanIssues({w:1200,h:900,lap:10,mean:130,glare:0}),['BLURRY']);
 assert.deepEqual(scanIssues({w:1200,h:900,lap:300,mean:30,glare:0}),['DARK']);
 assert.deepEqual(scanIssues({w:1200,h:900,lap:300,mean:130,glare:0.2}),['GLARE']);
 assert.deepEqual(scanIssues({w:400,h:300,lap:300,mean:130,glare:0}),['TOO_SMALL']);
 const st=brightnessStats(new Uint8Array([255,255,0,0]));assert.equal(st.mean,127.5);assert.equal(st.glare,0.5)});
