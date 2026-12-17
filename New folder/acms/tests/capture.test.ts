import test from 'node:test';import assert from 'node:assert/strict';
import {parseUA,diagnose,mapMediaError,MEDIA_MSG,type Env} from '../lib/face/env';
import {fitSize,looksLikeImage,isHeic} from '../lib/face/image';
const E=(o:Partial<Env>={}):Env=>({secure:true,hasMedia:true,inApp:null,ios:false,android:false,lowEnd:false,...o});

test('محیط سالم: بدون راهنما',()=>assert.equal(diagnose(E()),null));
test('http: علت INSECURE (حتی اگر mediaDevices هم نباشد)',()=>{const d=diagnose(E({secure:false,hasMedia:false}));assert.equal(d?.code,'INSECURE');assert.match(d!.message,/https/)});
test('مرورگر داخلی بدون mediaDevices: IN_APP با راه‌حل «گرفتن عکس با دوربین گوشی»',()=>{const d=diagnose(E({hasMedia:false,inApp:'rubika'}));assert.equal(d?.code,'IN_APP');assert.ok(d!.advice.some(x=>x.includes('دوربین گوشی')))});
test('مرورگر قدیمی: NO_API',()=>assert.equal(diagnose(E({hasMedia:false}))?.code,'NO_API'));
test('مرورگر داخلی ولی mediaDevices موجود: مانع نمی‌شویم (تصمیم با نتیجهٔ واقعی)',()=>assert.equal(diagnose(E({inApp:'telegram'})),null));

test('parseUA: نمونه‌ها',()=>{
 assert.equal(parseUA('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36 Instagram 300.0').inApp,'instagram');
 assert.equal(parseUA('Mozilla/5.0 (Linux; Android 12; SM-A; wv) AppleWebKit Chrome/110 Mobile Safari').inApp,'other');
 assert.equal(parseUA('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605 Mobile/15E148').inApp,'other'); // WKWebView
 assert.equal(parseUA('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605 Version/17 Mobile/15E148 Safari/604.1').inApp,null);
 assert.equal(parseUA('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36').inApp,null);
 assert.equal(parseUA('Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537.36').android,false)});

test('mapMediaError: همهٔ خطاها پیام جدا دارند',()=>{
 for(const [n,k] of Object.entries({NotAllowedError:'DENIED',SecurityError:'SECURITY',NotFoundError:'NO_DEVICE',NotReadableError:'BUSY',OverconstrainedError:'CONSTRAINT',Weird:'UNKNOWN'}))assert.equal(mapMediaError(n),k);
 assert.equal(mapMediaError(undefined),'UNKNOWN');
 const msgs=Object.values(MEDIA_MSG).map(m=>m.cam);assert.equal(new Set(msgs).size,msgs.length)});

test('fitSize: کوچک‌سازی با حفظ نسبت، هرگز بزرگ‌نمایی',()=>{
 assert.deepEqual(fitSize(4032,3024,1600),{w:1600,h:1200});assert.deepEqual(fitSize(3024,4032,1600),{w:1200,h:1600});
 assert.deepEqual(fitSize(800,600,1600),{w:800,h:600});assert.deepEqual(fitSize(0,0,1600),{w:1,h:1})});
test('looksLikeImage/isHeic: نوع خالی (مدیر فایل اندروید) و HEIC',()=>{
 assert.ok(looksLikeImage('a.jpg',''));assert.ok(looksLikeImage('IMG_1.HEIC',''));assert.ok(looksLikeImage('x','image/webp'));
 assert.ok(!looksLikeImage('a.pdf','application/pdf'));assert.ok(isHeic('a.heic',''));assert.ok(isHeic('a','image/heif'));assert.ok(!isHeic('a.jpg','image/jpeg'))});
