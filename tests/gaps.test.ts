import test from 'node:test';import assert from 'node:assert/strict';
import {serviceAllowed,audienceOf,filterServices} from '../lib/portal-core';
import {decideCheckIn,decideCheckOut,faceRequiredFor,faceGate,attendanceScope,clampDays,MAX_SHIFT_MS,workedMinutes} from '../lib/attendance-core';
import {indicators,summarize,safeUsername,cleanDetail,deviceHash} from '../lib/security-core';
import {originAllowed} from '../lib/csrf-core';
import {toExcelXml} from '../lib/reports-core';
import {effectivePermissions,PERMISSIONS,ROLE_DEFAULTS} from '../lib/rbac-core';
const NOW=new Date(Date.UTC(2026,10,13,10,0));

test('audience: تنظیم صریح بر کد غالب است؛ ردیف قدیمی (خالی) به قاعدهٔ VISA برمی‌گردد',()=>{
 assert.ok(serviceAllowed('LOAN','AF','AFGHAN'));assert.ok(!serviceAllowed('LOAN','IR','AFGHAN'));
 assert.ok(serviceAllowed('E_VISA','IR','NON_AFGHAN'));assert.ok(!serviceAllowed('E_VISA','AF','NON_AFGHAN'));
 assert.equal(audienceOf('VISA',''),'NON_AFGHAN');assert.equal(audienceOf('VISA',null),'NON_AFGHAN');assert.equal(audienceOf('PASSPORT',''),'AFGHAN');
 assert.equal(audienceOf('VISA','garbage'),'NON_AFGHAN');
 for(const bad of [undefined,null,'',42,'af','??'])for(const a of ['AFGHAN','NON_AFGHAN'])assert.ok(!serviceAllowed('X',bad,a))});
test('filterServices با audience',()=>{const all=[{code:'PASSPORT',audience:''},{code:'VISA',audience:''},{code:'E_VISA',audience:'NON_AFGHAN'}];
 assert.deepEqual(filterServices(all,'OTHER').map(x=>x.code),['VISA','E_VISA']);assert.deepEqual(filterServices(all,'AF').map(x=>x.code),['PASSPORT']);assert.deepEqual(filterServices(all,null),[])});

test('حضور: ورود دوباره رد؛ شیفت معلق بسته و ورود تازه مجاز؛ خروج بدون ورود رد',()=>{
 const open={id:'a',checkInAt:new Date(+NOW-3_600_000)};
 assert.deepEqual(decideCheckIn(null,NOW),{ok:true});assert.deepEqual(decideCheckIn(open,NOW),{ok:false,code:'ALREADY_IN'});
 const stale={id:'b',checkInAt:new Date(+NOW-MAX_SHIFT_MS-1)};assert.deepEqual(decideCheckIn(stale,NOW),{ok:true,closeStaleId:'b'});
 assert.deepEqual(decideCheckOut(null,NOW),{ok:false,code:'NOT_IN'});assert.deepEqual(decideCheckOut(open,NOW),{ok:true,flagged:false});assert.deepEqual(decideCheckOut(stale,NOW),{ok:true,flagged:true});
 assert.equal(workedMinutes(open.checkInAt,NOW),60);assert.equal(workedMinutes(NOW,open.checkInAt),0)});
test('حضور: چهره fail-closed و شهروند هرگز',()=>{
 assert.ok(faceRequiredFor('PASSPORT_OFFICER','*'));assert.ok(faceRequiredFor('FINANCE','FINANCE, OFFICER'));assert.ok(!faceRequiredFor('OFFICER','FINANCE'));assert.ok(!faceRequiredFor('CITIZEN','*'));assert.ok(!faceRequiredFor('OFFICER',undefined));
 assert.ok(faceGate(false,false));assert.ok(faceGate(true,true));assert.ok(!faceGate(true,false))});
test('حضور: دامنهٔ دید',()=>{
 assert.deepEqual(attendanceScope('IT_ADMIN',null,true),{kind:'all'});assert.deepEqual(attendanceScope('CONSULAR_ADMIN','c1',true),{kind:'branch',consulateId:'c1'});
 assert.deepEqual(attendanceScope('CONSULAR_ADMIN',null,true),{kind:'none'});assert.deepEqual(attendanceScope('OFFICER','c1',true),{kind:'none'});assert.deepEqual(attendanceScope('SUPER_ADMIN',null,false),{kind:'none'});
 assert.equal(clampDays('x'),7);assert.equal(clampDays(500),92);assert.equal(clampDays(3),3);assert.equal(clampDays(0),7)});
test('RBAC حضور: IT می‌بیند ولی مجوز پرونده ندارد؛ افسر فقط حضور خود؛ مدیر شعبه می‌بیند',()=>{
 const it=effectivePermissions('IT_ADMIN','');assert.ok(it.includes('attendance.view')&&it.includes('attendance.self')&&!it.includes('case.review'));
 const of=effectivePermissions('OFFICER','');assert.ok(of.includes('attendance.self')&&!of.includes('attendance.view'));
 assert.ok(effectivePermissions('CONSULAR_ADMIN','').includes('attendance.view'));assert.ok(!effectivePermissions('CITIZEN','').includes('attendance.self'));
 assert.ok(PERMISSIONS.includes('attendance.view'));assert.equal(new Set(ROLE_DEFAULTS.OFFICER).size,ROLE_DEFAULTS.OFFICER.length)});

test('امنیت: شاخص‌های brute force / flood / probing با پنجرهٔ زمانی',()=>{
 const t=(m:number)=>new Date(+NOW-m*60_000);const ev=(type:string,ip:string|null,userId:string|null,m:number)=>({type,ip,userId,createdAt:t(m)});
 const e=[...Array(5).fill(0).map((_,i)=>ev('LOGIN_FAILED','1.1.1.1',null,i)),...Array(4).fill(0).map((_,i)=>ev('LOGIN_FAILED','2.2.2.2',null,i)),
  ...Array(10).fill(0).map((_,i)=>ev('RATE_LIMITED','3.3.3.3',null,i)),...Array(3).fill(0).map((_,i)=>ev('ACCESS_DENIED',null,'u1',i)),ev('LOGIN_FAILED','4.4.4.4',null,60)];
 const r=indicators(e,NOW);assert.deepEqual(r.map(x=>x.kind+':'+x.subject).sort(),['BRUTE_FORCE:1.1.1.1','FLOOD:3.3.3.3','PROBING:u1']);
 assert.equal(indicators([...Array(9).fill(0).map(()=>ev('LOGIN_FAILED','9.9.9.9',null,60))],NOW).length,0);
 const s=summarize(e);assert.equal(s.total,e.length);assert.equal(s.byType.LOGIN_FAILED,10);assert.equal(s.topIps[0].ip,'3.3.3.3')});
test('امنیت: رمزِ تایپ‌شده در فیلد نام‌کاربری ثبت نمی‌شود؛ detail پاک‌سازی می‌شود',()=>{
 assert.equal(safeUsername('Admin.User'),'admin.user');assert.equal(safeUsername('P@ssw0rd!x'),'invalid-format');assert.equal(safeUsername(null),'invalid-format');
 assert.equal(cleanDetail('a\nb\u0000c'),'a b c');assert.equal(cleanDetail('x'.repeat(999)).length,300);
 assert.equal(deviceHash('UA','fa').length,16);assert.equal(deviceHash('UA','fa'),deviceHash('UA','fa'));assert.notEqual(deviceHash('UA','fa'),deviceHash('UB','fa'))});

test('CSRF: مبدأ',()=>{const h=['acms.example','internal:3000'];const o=(method:string,origin?:string|null,sfs?:string|null)=>originAllowed({method,origin,secFetchSite:sfs,hosts:h});
 assert.ok(o('GET','https://evil.example'));assert.ok(o('POST','https://acms.example'));assert.ok(o('POST',null));
 assert.ok(!o('POST','https://evil.example'));assert.ok(!o('DELETE','null'));assert.ok(!o('POST','https://acms.example','cross-site'));assert.ok(!o('PATCH','not a url'));
 assert.ok(!o('POST','https://acms.example.evil.com'));assert.ok(o('POST','https://ACMS.example'))});

test('Excel: escape، محافظت فرمول، عدد واقعی',()=>{
 const x=toExcelXml([['=HYPERLINK("x")','a<b&c',12,Infinity,null],['-5']],'گزارش/۱:ماه');
 assert.ok(x.includes("'=HYPERLINK(&quot;x&quot;)"));assert.ok(x.includes('a&lt;b&amp;c'));assert.ok(x.includes('ss:Type="Number">12<'));assert.ok(!x.includes('>Infinity<')||x.includes('String">Infinity'));
 assert.ok(x.includes('ss:Name="گزارش ۱ ماه"'));assert.ok(x.includes('>-5<'));assert.ok(!/[\u0000-\u0008]/.test(toExcelXml([['a\u0001b']])))});

import {nextBucket,verdict} from '../lib/ratelimit-core';
test('rate limit مشترک: پنجرهٔ ثابت، سقف، و شروع پنجرهٔ تازه پس از انقضا',()=>{
 const t0=new Date(Date.UTC(2026,10,13,10,0,0));const W=60_000;
 let b=nextBucket(null,t0,W);assert.equal(b.count,1);assert.equal(+b.resetAt,+t0+W);
 for(let i=2;i<=3;i++)b=nextBucket(b,new Date(+t0+i*1000),W);assert.equal(b.count,3);assert.equal(+b.resetAt,+t0+W);
 assert.ok(verdict(3,3,b.resetAt,new Date(+t0+5000)).ok);const v=verdict(4,3,b.resetAt,new Date(+t0+5000));assert.ok(!v.ok);assert.equal(v.retryAfter,55);
 const n=nextBucket(b,new Date(+t0+W),W);assert.equal(n.count,1);assert.equal(+n.resetAt,+t0+2*W);
 assert.equal(verdict(99,1,new Date(+t0),new Date(+t0+9999)).retryAfter,1)});

import {sealField,openField,isSealed,reseal,needsReseal,idHash,normalizeIdNumber,CTX,dupWhere} from '../lib/field-crypto';
const K1='k1-'+'a'.repeat(40),K2='k2-'+'b'.repeat(40),H='h-'+'c'.repeat(40);
const E1={ID_ENC_KEY:K1,ID_HASH_KEY:H};
test('AEAD: رفت‌وبرگشت، IV تصادفی، و متن آشکار در خروجی نیست',()=>{
 const a=sealField('P1234567',CTX.profileId,E1),b=sealField('P1234567',CTX.profileId,E1);
 assert.ok(isSealed(a));assert.notEqual(a,b);assert.ok(!a.includes('P1234567'));assert.equal(openField(a,CTX.profileId,E1),'P1234567');assert.equal(openField(b,CTX.profileId,E1),'P1234567');
 assert.equal(openField('LEGACY-PLAIN',CTX.profileId,E1),'LEGACY-PLAIN');assert.equal(openField(null,CTX.profileId,E1),'');assert.equal(sealField('',CTX.profileId,E1).startsWith('enc:v1:'),true)});
test('AEAD: دستکاری، context اشتباه و کلید اشتباه رد می‌شود',()=>{
 const a=sealField('P1234567',CTX.profileId,E1);
 assert.throws(()=>openField(a,CTX.familyId,E1));
 assert.throws(()=>openField(a,CTX.transferSenderId,E1));
 const parts=a.split(':');const ct=Buffer.from(parts[5],'base64url');ct[0]^=1;parts[5]=ct.toString('base64url');assert.throws(()=>openField(parts.join(':'),CTX.profileId,E1));
 assert.throws(()=>openField(a,CTX.profileId,{ID_ENC_KEY:K2,ID_HASH_KEY:H}),/FIELD_KEY_UNKNOWN/);
 assert.throws(()=>openField('enc:v1:x',CTX.profileId,E1),/FIELD_CORRUPT/)});
test('AEAD: شماره مدرک فرستندهٔ انتقال با context مستقل رمز می‌شود',()=>{
 const sealed=sealField('AF-123456',CTX.transferSenderId,E1);
 assert.ok(isSealed(sealed));assert.ok(!sealed.includes('AF-123456'));
 assert.equal(openField(sealed,CTX.transferSenderId,E1),'AF-123456');
 assert.throws(()=>openField(sealed,CTX.profileId,E1));
});
test('AEAD: چرخش کلید با ID_ENC_KEY_PREV',()=>{
 const old=sealField('T-998877',CTX.familyId,E1);const E2={ID_ENC_KEY:K2,ID_ENC_KEY_PREV:K1,ID_HASH_KEY:H};
 assert.equal(openField(old,CTX.familyId,E2),'T-998877');assert.ok(needsReseal(old,E2));const n=reseal(old,CTX.familyId,E2);assert.ok(!needsReseal(n,E2));assert.equal(openField(n,CTX.familyId,E2),'T-998877');
 assert.throws(()=>openField(n,CTX.familyId,E1));assert.ok(needsReseal('plain',E2))});
test('کلید ضعیف یا نبود کلید: خطا (fail-closed)',()=>{
 assert.throws(()=>sealField('x',CTX.profileId,{}),/ID_ENC_KEY/);assert.throws(()=>sealField('x',CTX.profileId,{ID_ENC_KEY:'short'}),/ID_ENC_KEY/);
 assert.throws(()=>idHash('PASSPORT','P1',{ID_ENC_KEY:K1}),/ID_HASH_KEY/)});
test('blind index: پایدار، نرمال‌شده، وابسته به نوع و کلید؛ شرط dup قدیمی را هم می‌گیرد',()=>{
 assert.equal(idHash('PASSPORT','p 123 456',E1),idHash('PASSPORT','P123456',E1));assert.notEqual(idHash('PASSPORT','P123456',E1),idHash('TAZKIRA','P123456',E1));
 assert.notEqual(idHash('PASSPORT','P123456',E1),idHash('PASSPORT','P123456',{...E1,ID_HASH_KEY:'z'.repeat(40)}));assert.ok(!idHash('PASSPORT','P123456',E1).includes('123456'));
 assert.equal(normalizeIdNumber(' ab 1 '),'AB1');
 const w=dupWhere('PASSPORT','P1',E1);assert.equal(w.OR.length,2);assert.deepEqual(w.OR[1],{identityDocumentType:'PASSPORT',identityDocumentNumber:'P1'})});
