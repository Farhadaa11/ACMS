import test from 'node:test';import assert from 'node:assert/strict';
import {genOtp,genLinkCode,hashCode,codesMatch,pepper,extractLinkCode,normalizeOtp,renderTemplate,pickTemplate,DEFAULT_TEMPLATES,eventsForStatus,backoffMs,classifyFailure,extractMessages,nextOffset,EVENT_KEYS,OTP_TTL_MS,OTP_MAX_ATTEMPTS,dedupeKey} from '../lib/notifications/messenger-core';
import {RubikaProvider,rubikaCall,rubikaConfigured} from '../lib/notifications/rubika';

test('OTP: ۶ رقم، اعتبار ۵ دقیقه، حداکثر ۵ تلاش',()=>{
 for(let i=0;i<200;i++)assert.match(genOtp(),/^\d{6}$/);
 assert.equal(OTP_TTL_MS,300_000);assert.equal(OTP_MAX_ATTEMPTS,5)});
test('کد اتصال: قالب و الفبای بدون نویسهٔ مبهم؛ تصادفی بودن',()=>{
 const s=new Set();for(let i=0;i<300;i++){const c=genLinkCode();assert.match(c,/^ACMS-[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/);s.add(c)}assert.ok(s.size>295)});
test('هش: HMAC وابسته به pepper و purpose؛ مقایسهٔ ایمن',()=>{
 const k='k'.repeat(40);const h=hashCode('123456','LOGIN',k);
 assert.equal(h,hashCode('123456','LOGIN',k));assert.notEqual(h,hashCode('123456','LINK',k));assert.notEqual(h,hashCode('123456','LOGIN','x'.repeat(40)));
 assert.ok(codesMatch(h,h));assert.ok(!codesMatch(h,hashCode('123457','LOGIN',k)));assert.ok(!codesMatch(h,'zz'));assert.ok(!codesMatch('',''))});
test('pepper: بدون مقدار قوی خطا می‌دهد',()=>{
 const old=process.env.OTP_PEPPER;delete process.env.OTP_PEPPER;assert.throws(()=>pepper());process.env.OTP_PEPPER='short';assert.throws(()=>pepper());
 process.env.OTP_PEPPER='p'.repeat(32);assert.equal(pepper().length,32);if(old===undefined)delete process.env.OTP_PEPPER;else process.env.OTP_PEPPER=old});
test('استخراج کد اتصال از متن کاربر',()=>{
 assert.equal(extractLinkCode('ACMS-ABCD2345'),'ACMS-ABCD2345');
 assert.equal(extractLinkCode('  acms-abcd2345 '),'ACMS-ABCD2345');
 assert.equal(extractLinkCode('کد من: ACMS ABCD 2345 ممنونم'),'ACMS-ABCD2345');
 assert.equal(extractLinkCode('ACMS-ABCD۲۳۴۵'),'ACMS-ABCD2345','ارقام فارسی');
 for(const bad of ['','سلام','ACMS-ABCD234','ACMS-ABCD2O45','ACMS-ABCD2I45','123456',null,undefined])assert.equal(extractLinkCode(bad as any),null,String(bad))});
test('نرمال‌سازی کد ورود',()=>{assert.equal(normalizeOtp('۱۲۳ ۴۵۶'),'123456');assert.equal(normalizeOtp('12-34-56'),'123456')});
test('قالب: جای‌گذاری، حذف ناشناخته، قالب سفارشی نامعتبر → پیش‌فرض',()=>{
 assert.equal(renderTemplate('پرونده {tracking} ({service}) {status} {evil}',{tracking:'ACMS-1',service:'پاسپورت',status:'تکمیل'}),'پرونده ACMS-1 (پاسپورت) تکمیل ');
 assert.equal(pickTemplate('STATUS_CHANGED',{STATUS_CHANGED:'x'}),DEFAULT_TEMPLATES.STATUS_CHANGED);
 assert.equal(pickTemplate('STATUS_CHANGED',{STATUS_CHANGED:'متن سفارشی {tracking}'}),'متن سفارشی {tracking}');
 assert.equal(pickTemplate('STATUS_CHANGED',null),DEFAULT_TEMPLATES.STATUS_CHANGED);
 for(const k of EVENT_KEYS){assert.ok(DEFAULT_TEMPLATES[k].includes('{tracking}'),k);assert.ok(!/[0-9]{8,}/.test(DEFAULT_TEMPLATES[k]))}});
test('قالب‌های پیش‌فرض اطلاعات هویتی نمی‌خواهند',()=>{for(const k of EVENT_KEYS)assert.ok(!/\{(name|father|passport|phone|nationalId|note)\}/.test(DEFAULT_TEMPLATES[k]),k)});
test('نگاشت وضعیت پرونده به رویداد اعلان',()=>{
 assert.deepEqual(eventsForStatus('NEEDS_CORRECTION','PASSPORT'),['NEEDS_CORRECTION']);
 assert.deepEqual(eventsForStatus('MANAGER_APPROVED','VISA'),['REVIEW_COMPLETED']);
 assert.deepEqual(eventsForStatus('COMPLETED','PASSPORT'),['PASSPORT_READY']);assert.deepEqual(eventsForStatus('COMPLETED','VISA'),['STATUS_CHANGED']);
 assert.deepEqual(eventsForStatus('READY_FOR_PICKUP','PASSPORT'),['PASSPORT_READY_FOR_PICKUP']);assert.deepEqual(eventsForStatus('READY_FOR_PICKUP','BIRTH'),['STATUS_CHANGED']);
 assert.deepEqual(eventsForStatus('UNDER_REVIEW','PASSPORT'),['STATUS_CHANGED']);assert.deepEqual(eventsForStatus('SUBMITTED','PASSPORT'),[])});
test('کلید ضدتکرار پایدار است',()=>assert.equal(dedupeKey('STATUS_CHANGED','r1','x'),'STATUS_CHANGED:r1:x'));
test('تلاش مجدد: پلکانی و سقف؛ طبقه‌بندی خطا',()=>{
 assert.deepEqual([1,2,3,4,9].map(backoffMs),[60_000,300_000,1_800_000,7_200_000,7_200_000]);
 for(const c of ['RUBIKA_TIMEOUT','RUBIKA_NETWORK','RUBIKA_HTTP_429','RUBIKA_HTTP_500','RUBIKA_HTTP_503'])assert.equal(classifyFailure(c),'RETRY',c);
 for(const c of ['RUBIKA_HTTP_400','RUBIKA_HTTP_401','RUBIKA_HTTP_403','RUBIKA_HTTP_404','RUBIKA_REJECTED','RUBIKA_BAD_RESPONSE','RUBIKA_NOT_CONFIGURED','RUBIKA_DISABLED'])assert.equal(classifyFailure(c),'PERMANENT',c)});
test('تجزیهٔ getUpdates: کاربر پذیرفته، ربات/ناقص رد',()=>{
 const raw={data:{updates:[
  {type:'NewMessage',chat_id:'b0A',new_message:{text:'ACMS-ABCD2345',sender_id:'u1',sender_type:'User'}},
  {type:'NewMessage',chat_id:'b0B',new_message:{text:'x',sender_id:'bot',sender_type:'Bot'}},
  {type:'NewMessage',new_message:{text:'no chat'}},{type:'StartedBot',chat_id:'b0C'},null,{chat_id:'b0D',new_message:{text:5}}],next_offset_id:'NEXT'}};
 const m=extractMessages(raw);assert.equal(m.length,1);assert.equal(m[0].chatId,'b0A');assert.equal(nextOffset(raw),'NEXT');
 assert.deepEqual(extractMessages(null),[]);assert.deepEqual(extractMessages({updates:'x'}),[]);assert.equal(extractMessages({updates:[{chat_id:'c',new_message:{text:'t'}}]}).length,1)});

// ---- کلاینت روبیکا با fetch جعلی: فرمت درخواست طبق مستندات رسمی؛ توکن هرگز در خطا نمی‌آید ----
const TOKEN='SECRET-TOKEN-ABCDEFGHIJKLMNOP';
const withEnv=async(fn:()=>Promise<void>)=>{const o={t:process.env.RUBIKA_BOT_TOKEN,b:process.env.RUBIKA_API_BASE_URL};process.env.RUBIKA_BOT_TOKEN=TOKEN;delete process.env.RUBIKA_API_BASE_URL;try{await fn()}finally{if(o.t===undefined)delete process.env.RUBIKA_BOT_TOKEN;else process.env.RUBIKA_BOT_TOKEN=o.t;if(o.b!==undefined)process.env.RUBIKA_API_BASE_URL=o.b}};
const resp=(status:number,body:any)=>({ok:status>=200&&status<300,status,json:async()=>body}) as any;
test('sendMessage: آدرس و بدنه مطابق مستندات رسمی',()=>withEnv(async()=>{
 let seen:any;const p=new RubikaProvider((async(u:any,o:any)=>{seen={u,o};return resp(200,{status:'OK',data:{message_id:'123'}})}) as any);
 const r=await p.send({recipient:'b0CHAT',text:'سلام',language:'fa',templateKey:'T'});
 assert.deepEqual(r,{ok:true,providerMessageId:'123'});assert.equal(seen.u,`https://botapi.rubika.ir/v3/${TOKEN}/sendMessage`);
 assert.equal(seen.o.method,'POST');assert.equal(seen.o.headers['content-type'],'application/json');assert.deepEqual(JSON.parse(seen.o.body),{chat_id:'b0CHAT',text:'سلام'})}));
test('خطاها: HTTP، شبکه، رد صریح؛ توکن در errorCode نیست',()=>withEnv(async()=>{
 const run=(f:any)=>new RubikaProvider(f).send({recipient:'c',text:'t',language:'fa',templateKey:'T'});
 const a=await run(async()=>resp(403,{}));const b=await run(async()=>{throw new TypeError('fetch failed '+TOKEN)});
 const c=await run(async()=>resp(200,{status:'ERROR_GENERIC'}));const d=await run(async()=>{const e:any=new Error('t');e.name='TimeoutError';throw e});const e2=await run(async()=>resp(200,undefined));
 assert.deepEqual(a,{ok:false,errorCode:'RUBIKA_HTTP_403'});assert.deepEqual(b,{ok:false,errorCode:'RUBIKA_NETWORK'});assert.deepEqual(c,{ok:false,errorCode:'RUBIKA_REJECTED'});assert.deepEqual(d,{ok:false,errorCode:'RUBIKA_TIMEOUT'});assert.deepEqual(e2,{ok:false,errorCode:'RUBIKA_BAD_RESPONSE'});
 for(const r of [a,b,c,d,e2])assert.ok(!JSON.stringify(r).includes(TOKEN))}));
test('بدون توکن: NOT_CONFIGURED و هیچ درخواستی ارسال نمی‌شود',async()=>{
 const o=process.env.RUBIKA_BOT_TOKEN;delete process.env.RUBIKA_BOT_TOKEN;let called=false;
 const r=await rubikaCall('getMe',{},1000,(async()=>{called=true;return resp(200,{})}) as any);
 assert.deepEqual(r,{ok:false,errorCode:'RUBIKA_NOT_CONFIGURED'});assert.equal(called,false);assert.equal(rubikaConfigured(),false);if(o!==undefined)process.env.RUBIKA_BOT_TOKEN=o});
test('getUpdates: پارامترها به‌صورت JSON ارسال می‌شود',()=>withEnv(async()=>{
 let body:any,url:any;const r=await rubikaCall('getUpdates',{limit:50,offset_id:'X'},1000,(async(u:any,o:any)=>{url=u;body=JSON.parse(o.body);return resp(200,{data:{updates:[]}})}) as any);
 assert.ok(r.ok);assert.ok(url.endsWith('/getUpdates'));assert.deepEqual(body,{limit:50,offset_id:'X'})}));
