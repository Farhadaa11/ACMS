import test from 'node:test';
import assert from 'node:assert/strict';
import {stripSecrets,canViewStaffBiometricPhoto,canReviewBiometricEvidence,tempPasswordStatus,tempPasswordFields,TEMP_PASSWORD_TTL_MS} from '../lib/biometric-access-core';
import {validateUpload,inspectPdf,extensionOf,sniffKind,UPLOAD_LIMITS,requiresAntivirus} from '../lib/upload-policy-core';
import {redactLog} from '../lib/log-redact-core';
import {effectivePermissions} from '../lib/rbac-core';

const JPG=Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),Buffer.alloc(200,1)]);
const PNG=Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),Buffer.alloc(200,2)]);
const pdf=(pages:number,extra='')=>Buffer.from('%PDF-1.4\n1 0 obj<</Type/Pages/Count '+pages+'/Kids[]>>endobj\n'+Array.from({length:pages},(_,i)=>`${i+2} 0 obj<</Type/Page/Parent 1 0 R>>endobj\n`).join('')+extra+' trailer<<>>\n%%EOF\n','latin1');

test('مدیر کنسولی عکس بیومتریک کارمند را نمی‌بیند؛ خود شخص و مدیر کل می‌بینند',()=>{
 assert.equal(canViewStaffBiometricPhoto({id:'a',role:'CONSULAR_ADMIN'},'staff1'),false);
 assert.equal(canViewStaffBiometricPhoto({id:'it',role:'IT_ADMIN'},'staff1'),false);
 assert.equal(canViewStaffBiometricPhoto({id:'staff1',role:'OFFICER'},'staff1'),true);
 assert.equal(canViewStaffBiometricPhoto({id:'root',role:'SUPER_ADMIN'},'staff1'),true)});
test('شواهد بیومتریک: فقط خلاصه برای مدیر کل/مدیر کنسولی دارای case.review',()=>{
 assert.equal(canReviewBiometricEvidence({role:'CONSULAR_ADMIN',permissions:effectivePermissions('CONSULAR_ADMIN','')}),true);
 assert.equal(canReviewBiometricEvidence({role:'CONSULAR_ADMIN',permissions:effectivePermissions('CONSULAR_ADMIN','-case.review')}),false);
 assert.equal(canReviewBiometricEvidence({role:'OFFICER',permissions:effectivePermissions('OFFICER','')}),false)});
test('stripSecrets: رمز و الگوی خام در هر عمقی حذف می‌شود',()=>{
 const o=stripSecrets({id:1,passwordHash:'x',faceProfile:{descriptorEnc:'d',photoStoredName:'p',consentAt:new Date(0)},list:[{reportEnc:'r',ok:true}],temp:'t'});
 assert.deepEqual(Object.keys(o).sort(),['faceProfile','id','list']);
 assert.deepEqual(Object.keys(o.faceProfile),['consentAt']);assert.deepEqual(o.list,[{ok:true}])});
test('رمز موقت: اجبار به تغییر، انقضا، و پاک‌شدن پس از تغییر',()=>{
 const now=new Date('2026-11-13T10:00:00Z');const f=tempPasswordFields(now);
 assert.equal(+f.tempPasswordExpiresAt-+now,TEMP_PASSWORD_TTL_MS);
 assert.equal(tempPasswordStatus(f,now),'MUST_CHANGE');
 assert.equal(tempPasswordStatus(f,new Date(+now+TEMP_PASSWORD_TTL_MS)),'EXPIRED');
 assert.equal(tempPasswordStatus({mustChangePassword:false,tempPasswordExpiresAt:null},now),'OK')});

test('آپلود: JPG/PNG/PDF واقعی پذیرفته می‌شود',()=>{
 assert.equal(validateUpload({bytes:JPG,declaredMime:'image/jpeg',fileName:'a.jpg'}).ok,true);
 assert.equal(validateUpload({bytes:JPG,declaredMime:'image/jpeg',fileName:'a.JPEG'}).ok,true);
 assert.equal(validateUpload({bytes:PNG,declaredMime:'image/png',fileName:'a.png'}).ok,true);
 const r=validateUpload({bytes:pdf(3),declaredMime:'application/pdf',fileName:'a.pdf'});assert.ok(r.ok&&r.pages===3)});
test('آپلود: ناهماهنگی MIME/پسوند/محتوا رد می‌شود',()=>{
 assert.equal(validateUpload({bytes:Buffer.from('<?php echo 1;?>'),declaredMime:'image/jpeg',fileName:'a.jpg'}).ok,false);
 assert.equal(validateUpload({bytes:PNG,declaredMime:'image/jpeg',fileName:'a.jpg'}).ok,false);
 assert.equal(validateUpload({bytes:JPG,declaredMime:'image/jpeg',fileName:'a.png'}).ok,false);
 assert.equal(validateUpload({bytes:JPG,declaredMime:'image/jpeg',fileName:'a.php.jpg'}).ok,false);
 assert.equal(validateUpload({bytes:JPG,declaredMime:'image/jpeg',fileName:'noext'}).ok,false);
 assert.equal(validateUpload({bytes:JPG,declaredMime:'text/html',fileName:'a.jpg'}).ok,false);
 assert.equal(extensionOf('x.svg'),null)});
test('آپلود: سقف حجم و فایل خالی',()=>{
 const big=Buffer.concat([JPG,Buffer.alloc(UPLOAD_LIMITS.maxBytes)]);
 const r=validateUpload({bytes:big,declaredMime:'image/jpeg',fileName:'a.jpg'});assert.ok(!r.ok&&r.status===413);
 assert.equal(validateUpload({bytes:Buffer.alloc(0),declaredMime:'',fileName:'a.jpg'}).ok,false)});
test('PDF: سقف صفحات، محتوای فعال، رمزگذاری و ناقص',()=>{
 assert.equal(inspectPdf(pdf(10)).ok,true);
 const many=inspectPdf(pdf(11));assert.ok(!many.ok&&/حداکثر/.test(many.reason));
 for(const x of ['/OpenAction 1 0 R','/JavaScript (app.alert(1))','/JS (x)','/Launch','/EmbeddedFile','/AA <<>>'])assert.equal(inspectPdf(pdf(1,x)).ok,false,x);
 assert.equal(inspectPdf(pdf(1,'/Encrypt 9 0 R')).ok,false);
 for(const x of ['/Launc#68 ','/J#61vaScript (x)','/Open#41ction 1 0 R','/Embedded#46ile'])assert.equal(inspectPdf(pdf(1,x)).ok,false,'نام کدگذاری‌شده: '+x);
 assert.equal(inspectPdf(Buffer.from('%PDF-1.4\n/Type/Page')).ok,false);
 assert.equal(inspectPdf(pdf(1,'/Author(Js Smith)')).ok,true,'«Js» در متن عادی نباید خطای کاذب بدهد')});
test('PDF: صفحهٔ اعلام‌شده در /Count هم شمرده می‌شود (حتی اگر برگ‌ها فشرده باشند)',()=>{
 const sneaky=Buffer.from('%PDF-1.5\n1 0 obj<</Type/Pages/Count 400>>endobj\n%%EOF','latin1');
 assert.equal(inspectPdf(sneaky).ok,false)});
test('sniffKind: SVG/HTML/ZIP رد می‌شود',()=>{
 for(const s of ['<svg xmlns="http://www.w3.org/2000/svg"/>','<html></html>','PK\u0003\u0004zzzz','GIF89a....'])assert.equal(sniffKind(Buffer.from(s)),null)});

test('لاگ: رمز، توکن، data-URL، بردار و شمارهٔ بلند پاک می‌شود',()=>{
 const s=redactLog('login password=Abc12345! token: eyJhbGciOiJIUzI1NiJ9.eyJpZCI6IjEifQ.c2lnbmF0dXJl img=data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ vec=['+Array.from({length:20},(_,i)=>(i/10).toFixed(3)).join(',')+'] id=1234567890123');
 for(const leak of ['Abc12345','eyJhbGci','/9j/4AAQ','0.100,0.200','1234567890123'])assert.ok(!s.includes(leak),leak+' در لاگ مانده: '+s);
 assert.equal(redactLog('STAFF_CREATED:ali.rezai'),'STAFF_CREATED:ali.rezai');
 assert.equal(redactLog('x'.repeat(999)).length,300,'تکرار ساده فقط کوتاه می‌شود');
 const b64=Buffer.from(Array.from({length:90},(_,i)=>(i*37+11)%256)).toString('base64');const out=redactLog('x '+b64+' y');
 assert.ok(out.includes('[blob]')&&!out.includes(b64.slice(0,40)),out)});

// آزمون ساختاری (guard.ts به Prisma/Next وابسته است و در این آزمون‌های خالص بارگذاری نمی‌شود):
// یک بار توضیحِ `//` انتهای خط، `return` بعدی را خورد و actor() برای همه undefined می‌شد.
import {readFileSync} from 'fs';import path from 'path';
test('guard.ts: actor() پس از بررسی رمز موقت هنوز return دارد و توضیح تک‌خطی کد را نمی‌خورد',()=>{
 const src=readFileSync(path.join(__dirname,'..','lib','guard.ts'),'utf8');
 const line=src.split('\n').find(l=>l.includes('tempPasswordStatus(u'))!;assert.ok(line&&!line.includes('//'));
 assert.match(src,/tempPasswordStatus\(u,new Date\(\)\)!=='OK'\)return null;\s*\n\s*return\{id:u\.id/)});

import {issueNonce,checkNonce,NONCE_TTL_MS} from '../lib/upload-nonce-core';
test('نونس آپلود: امضا، کاربر و انقضا',()=>{
 const S='s'.repeat(40),t0=1_000_000,n=issueNonce('u1',S,t0);
 assert.equal(checkNonce(n,'u1',S,t0+1000).ok,true);
 assert.equal(checkNonce(n,'u2',S,t0+1000).ok,false,'کاربر دیگر');
 assert.equal(checkNonce(n,'u1','x'.repeat(40),t0+1000).ok,false,'کلید دیگر');
 assert.equal(checkNonce(n,'u1',S,t0+NONCE_TTL_MS+1).ok,false,'منقضی');
 assert.equal(checkNonce(n.slice(0,-3)+'AAA','u1',S,t0).ok,false,'دستکاری');
 assert.equal(checkNonce('','u1',S).ok,false)});

import {requirementsFor,allowedOwnDocs,ownDocAllowed,missingRequirements} from '../lib/required-docs-core';
test('مدارک مورد نیاز بر اساس تابعیت: افغان/ایرانی/سایر/نامشخص',()=>{
 assert.deepEqual(allowedOwnDocs('AF').sort(),['AMAYESH','PASSPORT','TAZKIRA']);
 assert.deepEqual(allowedOwnDocs('IR').sort(),['IRAN_NATIONAL_ID','PASSPORT']);
 assert.deepEqual(allowedOwnDocs('OTHER'),['PASSPORT']);
 assert.deepEqual(allowedOwnDocs(null),[]);assert.deepEqual(requirementsFor('XX'),[]);
 assert.equal(ownDocAllowed('OTHER','TAZKIRA'),false,'تذکره برای غیرافغان خواسته نمی‌شود');
 assert.equal(ownDocAllowed('AF','IRAN_NATIONAL_ID'),false);
 assert.equal(ownDocAllowed('IR','IRAN_NATIONAL_ID'),true)});
test('مدارک کم‌مانده: ایرانی هر دو را لازم دارد؛ افغان یکی کافی است؛ ردشده حساب نمی‌شود',()=>{
 assert.equal(missingRequirements('AF',[]).length,1);
 assert.equal(missingRequirements('AF',[{documentType:'TAZKIRA',reviewStatus:'PENDING'}]).length,0);
 assert.equal(missingRequirements('AF',[{documentType:'TAZKIRA',reviewStatus:'REJECTED'}]).length,1);
 assert.deepEqual(missingRequirements('IR',[{documentType:'PASSPORT',reviewStatus:'APPROVED'}]).map(r=>r.id),['ir-national']);
 assert.equal(missingRequirements('IR',[{documentType:'PASSPORT',reviewStatus:'PENDING'},{documentType:'IRAN_NATIONAL_ID',reviewStatus:'PENDING'}]).length,0);
 assert.equal(missingRequirements(null,[]).length,0)});

test('آنتی‌ویروس در Production اجباری است و فقط محیط غیر Production می‌تواند opt-in داشته باشد',()=>{
 assert.equal(requiresAntivirus('production',undefined),true);
 assert.equal(requiresAntivirus('production','0'),true);
 assert.equal(requiresAntivirus('development','1'),true);
 assert.equal(requiresAntivirus('development','0'),false);
 assert.equal(requiresAntivirus('test',undefined),false);
});
