import test from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';
import {performExchange,signBody,verifySignature,minimizeSubject,MAX_ATTEMPTS,type ExchangeStore,type ExchangeRow} from '../lib/gov-exchange';
const SECRET='s'.repeat(24);
const env=(o:Record<string,string>={})=>({ACMS_GOV_MOI_URL:'https://gov.test/api',ACMS_GOV_MOI_TOKEN:'tok',ACMS_GOV_MOI_AUTHORIZATION_REF:'AUTH-1',ACMS_GOV_MOI_RESPONSE_SECRET:SECRET,...o});
function memStore():ExchangeStore&{rows:Map<string,ExchangeRow>}{const rows=new Map<string,ExchangeRow>();let n=0;
 return{rows,async findByKey(k){return rows.get(k)||null},
  async createOrGet(d){const x=rows.get(d.idempotencyKey);if(x)return x;const r:ExchangeRow={id:'x'+(++n),system:d.system,kind:d.kind,requestId:d.requestId,idempotencyKey:d.idempotencyKey,status:'PENDING',attempts:0,trackingId:null,httpStatus:null,errorCode:null,lastAttemptAt:null};rows.set(d.idempotencyKey,r);return r},
  async claim(id,st,at,now){const r=[...rows.values()].find(v=>v.id===id)!;if(r.status!==st||r.attempts!==at)return false;r.status='PENDING';r.attempts++;r.lastAttemptAt=now;return true},
  async finish(id,d){const r=[...rows.values()].find(v=>v.id===id)!;Object.assign(r,{status:d.status,trackingId:d.trackingId??null,httpStatus:d.httpStatus??null,errorCode:d.errorCode??null})}}}
type Handler=(req:http.IncomingMessage,body:string,res:http.ServerResponse)=>void;
async function withServer(h:Handler,run:(f:typeof fetch,seen:{headers:http.IncomingHttpHeaders;body:string;url:string}[])=>Promise<void>){
 const seen:{headers:http.IncomingHttpHeaders;body:string;url:string}[]=[];
 const srv=http.createServer((q,r)=>{let b='';q.on('data',c=>b+=c);q.on('end',()=>{seen.push({headers:q.headers,body:b,url:q.url||''});h(q,b,r)})});
 await new Promise<void>(r=>srv.listen(0,'127.0.0.1',()=>r()));const port=(srv.address() as any).port;
 const f=((u:any,i:any)=>fetch(String(u).replace('https://gov.test','http://127.0.0.1:'+port),i)) as typeof fetch;
 try{await run(f,seen)}finally{srv.close()}}
const ok=(result:string,trackingId='TRK-1',secret=SECRET):Handler=>(_q,_b,r)=>{const body=JSON.stringify({trackingId,result});r.writeHead(200,{'x-signature':signBody(body,secret),'content-type':'application/json'});r.end(body)};
const input={system:'MOI' as const,kind:'IDENTITY_INQUIRY',requestId:'req1',subject:{fullName:'A B',fatherName:'C',dateOfBirth:'1990-01-01',documentType:'TAZKIRA',phone:'0912',address:'x',passportNumber:'P1'}};

test('بدون پیکربندی هیچ درخواست شبکه‌ای نمی‌رود',async()=>{
 await withServer(ok('MATCH'),async(f,seen)=>{const st=memStore();const o=await performExchange({store:st,env:{},fetchImpl:f},input);assert.equal(o.outcome,'BLOCKED_NOT_CONNECTED');assert.equal(seen.length,0);assert.equal(st.rows.size,0)})});
test('تبادل واقعی HTTP: هدرها، حداقل‌سازی داده و تأیید معتبر',async()=>{
 await withServer(ok('MATCH'),async(f,seen)=>{const st=memStore();const o=await performExchange({store:st,env:env(),fetchImpl:f},input);
  assert.equal(o.outcome,'DONE');assert.equal(o.interpretation,'CONFIRMED');assert.equal(o.trackingId,'TRK-1');assert.equal(seen.length,1);
  const s=seen[0];assert.equal(s.url,'/api/inquiry');assert.equal(s.headers.authorization,'Bearer tok');assert.equal(s.headers['x-authorization-ref'],'AUTH-1');assert.ok(String(s.headers['idempotency-key']).length===64);
  const sent=JSON.parse(s.body);assert.deepEqual(Object.keys(sent.subject).sort(),['dateOfBirth','documentType','fatherName','fullName']);assert.ok(!s.body.includes('0912')&&!s.body.includes('P1'))})});
test('Idempotency: درخواست تکراریِ تأییدشده دوباره ارسال نمی‌شود',async()=>{
 await withServer(ok('MATCH'),async(f,seen)=>{const st=memStore();const d={store:st,env:env(),fetchImpl:f};await performExchange(d,input);const o=await performExchange(d,input);assert.equal(o.outcome,'ALREADY_DONE');assert.equal(seen.length,1)})});
test('امضای نامعتبر = UNCONFIRMED، نه تأیید',async()=>{
 await withServer(ok('MATCH','T','x'.repeat(30)),async(f)=>{const o=await performExchange({store:memStore(),env:env(),fetchImpl:f},input);assert.equal(o.status,'UNCONFIRMED');assert.equal(o.interpretation,'UNCONFIRMED')})});
test('پاسخ MATCH بدون شناسهٔ پیگیری معتبر نیست',async()=>{
 await withServer((_q,_b,r)=>{const b=JSON.stringify({result:'MATCH'});r.writeHead(200,{'x-signature':signBody(b,SECRET)});r.end(b)},async(f)=>{const o=await performExchange({store:memStore(),env:env(),fetchImpl:f},input);assert.equal(o.status,'UNCONFIRMED')})});
test('NO_MATCH معتبر = REJECTED نهایی',async()=>{
 await withServer(ok('NO_MATCH'),async(f)=>{const o=await performExchange({store:memStore(),env:env(),fetchImpl:f},input);assert.equal(o.status,'REJECTED')})});
test('خطای ۵۰۰ و redirect تأیید نیستند و تلاش مجدد با backoff کنترل می‌شود',async()=>{
 let code=500;await withServer((_q,_b,r)=>{r.writeHead(code,code===302?{location:'http://evil.test/'}:{});r.end('{}')},async(f,seen)=>{
  const st=memStore();let now=new Date('2026-01-01T00:00:00Z');const d={store:st,env:env(),fetchImpl:f,now:()=>now};
  let o=await performExchange(d,input);assert.equal(o.status,'ERROR');assert.notEqual(o.interpretation,'CONFIRMED');
  o=await performExchange(d,input);assert.equal(o.outcome,'RETRY_TOO_SOON');assert.equal(seen.length,1);
  now=new Date(now.getTime()+31_000);code=302;o=await performExchange(d,input);assert.equal(o.status,'ERROR');assert.equal(seen.length,2);
  for(let i=0;i<5;i++){now=new Date(now.getTime()+200_000);o=await performExchange(d,input)}
  assert.equal(o.outcome,'MAX_ATTEMPTS');assert.equal(seen.length,MAX_ATTEMPTS)})});
test('قطع شبکه ERROR می‌دهد و تأیید نمی‌شود',async()=>{
 const f=(async()=>{throw new Error('boom')}) as unknown as typeof fetch;const o=await performExchange({store:memStore(),env:env(),fetchImpl:f},input);assert.equal(o.status,'ERROR');assert.equal(o.interpretation,'UNCONFIRMED')});
test('اجرای هم‌زمان: فقط یک ارسال واقعی',async()=>{
 await withServer((_q,_b,r)=>setTimeout(()=>ok('MATCH')(_q,_b,r),50),async(f,seen)=>{const st=memStore();const d={store:st,env:env(),fetchImpl:f};
  const rs=await Promise.all([1,2,3,4].map(()=>performExchange(d,input)));assert.equal(seen.length,1);assert.equal(rs.filter(x=>x.outcome==='DONE').length,1)})});
test('verifySignature و minimizeSubject',()=>{
 const b='{"a":1}';assert.ok(verifySignature(b,signBody(b,SECRET),SECRET));assert.ok(!verifySignature(b+' ',signBody(b,SECRET),SECRET));assert.ok(!verifySignature(b,'zz',SECRET));assert.ok(!verifySignature(b,null,SECRET));
 assert.deepEqual(minimizeSubject({fullName:' X ',phone:'1',documentType:''}),{fullName:'X'})});
