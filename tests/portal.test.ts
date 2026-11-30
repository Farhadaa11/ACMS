import test from 'node:test';import assert from 'node:assert/strict';
import {REQUEST_STATUSES,canMoveRequest} from '../lib/request-status';
import {allowedIdDocs,idDocAllowed,signupDocsOk,groupOf,groupCases,MY_GROUPS} from '../lib/portal-core';
test('تذکره فقط برای افغانستان',()=>{assert.ok(idDocAllowed('AF','TAZKIRA'));assert.ok(!idDocAllowed('IR','TAZKIRA'));assert.ok(!idDocAllowed('OTHER','TAZKIRA'));assert.ok(allowedIdDocs('OTHER').includes('OTHER'))});
test('ثبت‌نام: حداقل یک مدرک مجاز و ورودی نامعتبر رد',()=>{assert.ok(signupDocsOk('AF',['TAZKIRA']));assert.ok(!signupDocsOk('AF',[]));assert.ok(!signupDocsOk('IR',['TAZKIRA']));assert.ok(!signupDocsOk('XX',['PASSPORT']));assert.ok(!signupDocsOk('AF','PASSPORT'))});
test('هر وضعیت دقیقاً یک گروه دارد و همهٔ گروه‌ها قابل دست‌یابی‌اند',()=>{const seen=new Set(REQUEST_STATUSES.map(s=>groupOf(s)));seen.add(groupOf('UNDER_REVIEW',true));for(const g of MY_GROUPS)assert.ok(seen.has(g),g)});
test('اولویت نوبت: فقط پروندهٔ در جریان؛ نیازمند مدارک/پایانی‌ها ثابت',()=>{assert.equal(groupOf('IN_PROGRESS',true),'APPOINTMENT');assert.equal(groupOf('NEEDS_CORRECTION',true),'NEEDS_DOCS');assert.equal(groupOf('COMPLETED',true),'DONE');assert.equal(groupOf('REJECTED',true),'REJECTED');assert.equal(groupOf('???'),'REVIEW')});
test('groupCases: هیچ پرونده‌ای گم یا تکرار نمی‌شود',()=>{const rows=REQUEST_STATUSES.map(status=>({status}));const g=groupCases(rows);assert.equal(Object.values(g).flat().length,rows.length)});
test('REJECTED پایانی است؛ مسیر رد از مراحل بررسی مجاز، از SUBMITTED/COMPLETED نه',()=>{assert.ok(canMoveRequest('UNDER_REVIEW','REJECTED'));assert.ok(canMoveRequest('NEEDS_CORRECTION','REJECTED'));assert.ok(!canMoveRequest('SUBMITTED','REJECTED'));assert.ok(!canMoveRequest('COMPLETED','REJECTED',{override:true}));assert.ok(!canMoveRequest('REJECTED','UNDER_REVIEW'));assert.ok(canMoveRequest('REJECTED','UNDER_REVIEW',{override:true}))});

import {resolvePeriod,growthPct,summarizeRequests,csvCell,toCsv} from '../lib/reports-core';
const NOW=new Date(Date.UTC(2026,10,13,10,30)); // جمعه ۱۳ نوامبر ۲۰۲۶
test('گزارش: بازه‌ها و دورهٔ قبل',()=>{
 const d=resolvePeriod('daily',NOW) as any;assert.equal(d.from.toISOString(),'2026-11-13T00:00:00.000Z');assert.equal(d.prevFrom.toISOString(),'2026-11-12T00:00:00.000Z');
 const w=resolvePeriod('weekly',NOW) as any;assert.equal(w.from.toISOString(),'2026-11-09T00:00:00.000Z');assert.equal(w.to.toISOString(),'2026-11-16T00:00:00.000Z');
 const m=resolvePeriod('monthly',NOW) as any;assert.equal(m.from.toISOString(),'2026-11-01T00:00:00.000Z');assert.equal(m.prevFrom.toISOString(),'2026-10-01T00:00:00.000Z');
 const y=resolvePeriod('yearly',NOW) as any;assert.equal(y.prevFrom.toISOString(),'2025-01-01T00:00:00.000Z');
 const c=resolvePeriod('custom',NOW,'2026-11-01','2026-11-10') as any;assert.equal(c.to.toISOString(),'2026-11-11T00:00:00.000Z');assert.equal(c.prevFrom.toISOString(),'2026-10-22T00:00:00.000Z');
 for(const bad of [['custom','2026-11-10','2026-11-01'],['custom','x','y'],['custom','2020-01-01','2026-01-01'],['hourly',null,null]])assert.ok('error' in (resolvePeriod(bad[0] as string,NOW,bad[1],bad[2]) as any))});
test('گزارش: رشد درصدی مثل نمونهٔ پرامپت (۱۲٬۴۸۰ نسبت به ۱۰٬۹۲۰ = ‎+14.3٪)؛ دورهٔ قبل صفر ← null',()=>{
 assert.equal(growthPct(12480,10920),14.3);assert.equal(growthPct(5,10),-50);assert.equal(growthPct(3,0),null)});
test('گزارش: خلاصهٔ پرونده‌ها',()=>{
 const s=summarizeRequests([{status:'COMPLETED',serviceCode:'PASSPORT',consulateId:'a'},{status:'REJECTED',serviceCode:'PASSPORT',consulateId:'a'},{status:'NEEDS_CORRECTION',serviceCode:'VISA',consulateId:'b'},{status:'SUBMITTED',serviceCode:'VISA',consulateId:null}]);
 assert.deepEqual([s.created,s.completed,s.rejected,s.missingDocs,s.pending],[4,1,1,1,1]);assert.equal(s.completed+s.rejected+s.missingDocs+s.pending,s.created);assert.equal(s.byService.PASSPORT,2);assert.equal(s.byCenter['-'].count,1)});
test('CSV امن: Formula Injection خنثی می‌شود، اعداد منفی دست‌نخورده، نقل‌قول درست',()=>{
 assert.equal(csvCell('=HYPERLINK("x")'),`"'=HYPERLINK(""x"")"`);assert.equal(csvCell('+1+1'),"'+1+1");assert.equal(csvCell(-5),'-5');assert.equal(csvCell('a,b'),'"a,b"');assert.equal(csvCell(null),'');
 assert.ok(toCsv([['x',1]]).startsWith('\uFEFFx,1'))});
