import test from 'node:test';import assert from 'node:assert/strict';
import {routeRequest,remaining,norm,countryCodeOf,type Center} from '../lib/routing-core';
import {serviceAllowed,normalizeNationality,filterServices,portalOf,portalHome} from '../lib/portal-core';
const C=(id:string,type:string,juris:[string,string|null,number][],o:Partial<Center>={}):Center=>({id,code:id,name:id,type,active:true,dailyCapacity:0,load:0,
 jurisdictions:juris.map(([countryCode,region,priority])=>({countryCode,region,priority,active:true})),services:[{serviceCode:'PASSPORT',active:true}],...o});
const THR=C('THR','EMBASSY',[['IR',null,100]]),MHD=C('MHD','CONSULATE',[['IR','خراسان رضوی',100]]),ZAH=C('ZAH','CONSULATE',[['IR','سیستان و بلوچستان',100]]);
const all=[THR,MHD,ZAH];

test('منطقهٔ دقیق بر سفارت (کل‌کشور) مقدم است',()=>{const r=routeRequest('PASSPORT',{countryCode:'IR',region:'خراسان رضوی'},all);assert.ok(r.ok&&r.centerId==='MHD'&&r.reason==='REGION_MATCH')});
test('نرمال‌سازی ی/ک عربی و فاصله',()=>{assert.equal(norm(' خراسان\u200cرضوي '),'خراسان رضوی');const r=routeRequest('PASSPORT',{countryCode:'ir',region:'سيستان و بلوچستان'},all);assert.ok(r.ok&&r.centerId==='ZAH')});
test('منطقهٔ بدون مرکز اختصاصی: سفارت با حوزهٔ کل‌کشور',()=>{const r=routeRequest('PASSPORT',{countryCode:'IR',region:'تهران'},all);assert.ok(r.ok&&r.centerId==='THR'&&r.reason==='COUNTRY_MATCH')});
test('کشور بدون هیچ حوزه: پشتیبان سفارت',()=>{const r=routeRequest('PASSPORT',{countryCode:'TR'},all);assert.ok(r.ok&&r.centerId==='THR'&&r.reason==='FALLBACK_EMBASSY')});
test('مرکز غیرفعال یا بدون آن خدمت کنار می‌رود و دلیلش ثبت می‌شود',()=>{
 const r=routeRequest('VISA',{countryCode:'IR',region:'خراسان رضوی'},[C('A','CONSULATE',[['IR','خراسان رضوی',1]],{active:false}),C('B','CONSULATE',[['IR','خراسان رضوی',1]])]);
 assert.equal(r.ok,false);assert.deepEqual(r.skipped.map(s=>s.why).sort(),['INACTIVE','NO_SERVICE'])});
test('پرِ ظرفیت: سرریز به مرکز بعدی',()=>{const full={...MHD,dailyCapacity:10,load:10};const r=routeRequest('PASSPORT',{countryCode:'IR',region:'خراسان رضوی'},[THR,full,ZAH]);assert.ok(r.ok&&r.centerId==='THR'&&r.reason==='OVERFLOW'&&!r.waitlist)});
test('همه پر: لیست انتظار روی مناسب‌ترین مرکز؛ پرونده گم نمی‌شود',()=>{
 const f=(c:Center)=>({...c,dailyCapacity:5,load:9});const r=routeRequest('PASSPORT',{countryCode:'IR',region:'خراسان رضوی'},all.map(f));assert.ok(r.ok&&r.waitlist&&r.reason==='WAITLIST'&&r.centerId==='MHD')});
test('ظرفیت: کمترین سقف معتبر حاکم؛ ۰ = نامحدود؛ هرگز منفی',()=>{
 assert.equal(remaining({...THR,dailyCapacity:20,load:5},{serviceCode:'PASSPORT',active:true,dailyCapacity:8}),3);
 assert.equal(remaining(THR,{serviceCode:'PASSPORT',active:true}),null);assert.equal(remaining({...THR,dailyCapacity:2,load:9},{serviceCode:'PASSPORT',active:true}),0)});
test('تساوی امتیاز: ظرفیت بیشتر، سپس کد (قطعی)',()=>{
 const a=C('B','CONSULATE',[['IR',null,5]],{dailyCapacity:10,load:2}),b=C('A','CONSULATE',[['IR',null,5]],{dailyCapacity:10,load:6});
 const r=routeRequest('PASSPORT',{countryCode:'IR'},[b,a]);assert.ok(r.ok&&r.centerId==='B');
 const r2=routeRequest('PASSPORT',{countryCode:'IR'},[C('Z','CONSULATE',[['IR',null,5]]),C('Y','CONSULATE',[['IR',null,5]])]);assert.ok(r2.ok&&r2.centerId==='Y')});
test('ورودی ناقص: BAD_INPUT',()=>{assert.equal(routeRequest('',{countryCode:'IR'},all).ok,false);assert.equal(routeRequest('PASSPORT',{countryCode:''},all).ok,false)});
test('قانون تابعیت: افغان ← همه به‌جز ویزا؛ غیرافغان ← فقط ویزا؛ نامعتبر ← هیچ',()=>{
 for(const svc of ['PASSPORT','TAZKIRA','IDENTITY','ANYTHING_NEW']){assert.ok(serviceAllowed(svc,'AF'));assert.ok(!serviceAllowed(svc,'IR'));assert.ok(!serviceAllowed(svc,'OTHER'))}
 assert.ok(!serviceAllowed('VISA','AF'));assert.ok(serviceAllowed('VISA','IR'));assert.ok(serviceAllowed('VISA','OTHER'));
 for(const bad of ['??',undefined,null,'',42,'af'])for(const svc of ['VISA','PASSPORT'])assert.ok(!serviceAllowed(svc,bad))});
test('normalizeNationality: متن آزاد ← کد؛ ناشناخته ← OTHER (فقط ویزا)؛ خالی ← null',()=>{
 for(const x of ['افغانستان','  افغانستان ','Afghanistan','afghan','AF','افغانی'])assert.equal(normalizeNationality(x),'AF');
 for(const x of ['ایران','Iran','ايران'])assert.equal(normalizeNationality(x),'IR');
 for(const x of ['پاکستان','Pakistan','xyz'])assert.equal(normalizeNationality(x),'OTHER');
 for(const x of ['','   ',undefined,null,5])assert.equal(normalizeNationality(x),null)});
test('filterServices: غیرافغان فقط ویزا می‌بیند',()=>{
 const all=[{code:'PASSPORT'},{code:'TAZKIRA'},{code:'VISA'}];
 assert.deepEqual(filterServices(all,'OTHER').map(x=>x.code),['VISA']);assert.deepEqual(filterServices(all,'AF').map(x=>x.code),['PASSPORT','TAZKIRA']);assert.deepEqual(filterServices(all,null),[])});

test('countryCodeOf: متن آزاد کشور اقامت ← کد؛ ناشناخته ← null (حدس نمی‌زند)',()=>{
 for(const x of ['ایران','Iran',' ايران ','IR','ir'])assert.equal(countryCodeOf(x),'IR');assert.equal(countryCodeOf('Pakistan'),'PK');
 for(const x of ['','  ','Narnia',undefined,7])assert.equal(countryCodeOf(x),null)});
test('سناریوی کامل: ساکن مشهد ← مشهد؛ ساکن شیراز (بدون مرکز) ← سفارت با حوزهٔ کل‌کشور؛ مشهدِ پر ← سرریز به سفارت',()=>{
 const M=C('MHD','CONSULATE',[['IR','مشهد',100],['IR','خراسان رضوی',100]]);
 const a=routeRequest('PASSPORT',{countryCode:'IR',region:'مشهد'},[THR,M,ZAH]);assert.ok(a.ok&&a.centerId==='MHD');
 const b=routeRequest('PASSPORT',{countryCode:'IR',region:'شیراز'},[THR,M,ZAH]);assert.ok(b.ok&&b.centerId==='THR'&&b.reason==='COUNTRY_MATCH');
 const c=routeRequest('PASSPORT',{countryCode:'IR',region:'مشهد'},[THR,{...M,dailyCapacity:3,load:3},ZAH]);assert.ok(c.ok&&c.centerId==='THR'&&c.reason==='OVERFLOW')});

import {validateProfile} from '../lib/validation/profile';import {idDocAllowed} from '../lib/portal-core';
test('پورتال بر اساس تابعیت: افغان ← /account؛ ایرانی/سایر ← /visa',()=>{
 assert.equal(portalHome('AF'),'/account');assert.equal(portalHome('IR'),'/visa');assert.equal(portalHome('OTHER'),'/visa');assert.equal(portalOf('IR'),'VISA');assert.equal(portalOf(null),'AFGHAN')});
test('مدرک هویتی باید با تابعیت بخواند: تذکره فقط برای افغان',()=>{
 const base={fullName:'John Smith',fatherName:'Robert',phone:'+98 912 345 6789',dateOfBirth:'1990-05-17',gender:'MALE',residenceCountry:'ایران',residenceCity:'مشهد',address:'مشهد، خیابان نمونه',postalCode:'9187654321',identityDocumentNumber:'A1234567'};
 assert.equal(validateProfile({...base,nationality:'Pakistan',identityDocumentType:'TAZKIRA'}).ok,false);
 assert.equal(validateProfile({...base,nationality:'Pakistan',identityDocumentType:'PASSPORT'}).ok,true);
 assert.equal(validateProfile({...base,nationality:'افغانستان',identityDocumentType:'TAZKIRA'}).ok,true);
 const r=validateProfile({...base,nationality:'Afghanistan',identityDocumentType:'PASSPORT'});assert.ok(r.ok&&r.data.nationality==='AF')});

test('کارت آمایش: برای ثبت‌نام افغان پذیرفته می‌شود و برای غیرافغان نه',()=>{
 const base={fullName:'Ahmad Zahiri',fatherName:'Mohammad',phone:'+98 912 345 6789',dateOfBirth:'1990-05-17',gender:'MALE',residenceCountry:'ایران',residenceCity:'مشهد',address:'مشهد، خیابان نمونه',postalCode:'9187654321',identityDocumentNumber:'1234567890'};
 assert.equal(validateProfile({...base,nationality:'افغانستان',identityDocumentType:'AMAYESH'}).ok,true);
 assert.equal(validateProfile({...base,nationality:'Pakistan',identityDocumentType:'AMAYESH'}).ok,false);
 assert.ok(idDocAllowed('AF','AMAYESH'));assert.ok(!idDocAllowed('IR','AMAYESH'));assert.ok(!idDocAllowed('OTHER','AMAYESH'))});
