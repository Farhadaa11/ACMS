import test from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';
import {makeHttpAdapter} from '../lib/partners/http-adapter';
import {signBody} from '../lib/gov-exchange';
import {requiredParties,govIdentityBlocks,exchangeKind,transferExchangeRef} from '../lib/transfer-gov-gate-core';
const SECRET='k'.repeat(20);
const env={PARTNER_HTTP_URL:'https://bank.test/v1',PARTNER_HTTP_TOKEN:'tok',PARTNER_HTTP_RESPONSE_SECRET:SECRET};
type Seen={method?:string;url?:string;headers:http.IncomingHttpHeaders;body:string};
async function withBank(h:(q:Seen,r:http.ServerResponse)=>void,run:(f:typeof fetch,seen:Seen[])=>Promise<void>){
 const seen:Seen[]=[];const srv=http.createServer((q,r)=>{let b='';q.on('data',c=>b+=c);q.on('end',()=>{const s={method:q.method,url:q.url,headers:q.headers,body:b};seen.push(s);h(s,r)})});
 await new Promise<void>(r=>srv.listen(0,'127.0.0.1',()=>r()));const port=(srv.address() as any).port;
 const f=((u:any,i:any)=>fetch(String(u).replace('https://bank.test','http://127.0.0.1:'+port),i)) as typeof fetch;
 try{await run(f,seen)}finally{srv.close()}}
const signed=(o:unknown,status=200,secret=SECRET)=>(_q:Seen,r:http.ServerResponse)=>{const b=JSON.stringify(o);r.writeHead(status,{'x-signature':signBody(b,secret)});r.end(b)};
const inp={ref:'TRF-1',idemKey:'idem-12345678',sendCur:'IRT',sendMinor:1500000n,receiveCur:'AFN',receiveMinor:123456n,sender:{name:'A',idNo:'123'},receiver:{name:'B',bank:'X'}};

test('پیکربندی ناقص/غیر https آداپتور بانک را فعال نمی‌کند',()=>{
 assert.equal(makeHttpAdapter({}),null);assert.equal(makeHttpAdapter({...env,PARTNER_HTTP_URL:'http://bank.test'}),null);
 assert.equal(makeHttpAdapter({...env,PARTNER_HTTP_RESPONSE_SECRET:'short'}),null);assert.equal(makeHttpAdapter({...env,PARTNER_HTTP_TOKEN:''}),null)});
test('ارسال حواله: مسیر، هدرها، BigInt به‌صورت رشته و پذیرش امضاشده',async()=>{
 await withBank(signed({externalRef:'BNK-77',state:'ACCEPTED'}),async(f,seen)=>{
  const a=makeHttpAdapter(env,f)!;const r=await a.submit(inp);assert.deepEqual(r,{externalRef:'BNK-77',state:'ACCEPTED',message:undefined});
  const s=seen[0];assert.equal(s.method,'POST');assert.equal(s.url,'/v1/transfers');assert.equal(s.headers.authorization,'Bearer tok');assert.equal(s.headers['idempotency-key'],'idem-12345678');
  const b=JSON.parse(s.body);assert.equal(b.sendMinor,'1500000');assert.equal(b.receiveMinor,'123456')})});
test('امضای نامعتبر یا ساختار نامعتبر = خطا (نتیجهٔ نامشخص، نه پذیرش)',async()=>{
 await withBank(signed({externalRef:'BNK-1',state:'ACCEPTED'},200,'z'.repeat(30)),async(f)=>{await assert.rejects(makeHttpAdapter(env,f)!.submit(inp),/PARTNER_BAD_SIGNATURE/)});
 await withBank(signed({state:'ACCEPTED'}),async(f)=>{await assert.rejects(makeHttpAdapter(env,f)!.submit(inp),/PARTNER_BAD_RESPONSE/)});
 await withBank(signed({externalRef:'../x',state:'ACCEPTED'}),async(f)=>{await assert.rejects(makeHttpAdapter(env,f)!.submit(inp),/PARTNER_BAD_RESPONSE/)})});
test('۴۰۰ قطعی = REJECTED؛ ۵۰۰ و ۴۲۹ = خطای نامشخص',async()=>{
 await withBank((_q,r)=>{r.writeHead(422);r.end('{}')},async(f)=>{assert.equal((await makeHttpAdapter(env,f)!.submit(inp)).state,'REJECTED')});
 await withBank((_q,r)=>{r.writeHead(500);r.end('{}')},async(f)=>{await assert.rejects(makeHttpAdapter(env,f)!.submit(inp),/PARTNER_HTTP_500/)});
 await withBank((_q,r)=>{r.writeHead(429);r.end('{}')},async(f)=>{await assert.rejects(makeHttpAdapter(env,f)!.submit(inp),/PARTNER_HTTP_429/)})});
test('رد صریح امضاشدهٔ بانک = REJECTED',async()=>{
 await withBank(signed({state:'REJECTED',message:'حساب نامعتبر'}),async(f)=>{const r=await makeHttpAdapter(env,f)!.submit(inp);assert.equal(r.state,'REJECTED');assert.equal(r.message,'حساب نامعتبر')})});
test('استعلام وضعیت: PENDING/COMPLETED/FAILED و رد وضعیت ناشناخته',async()=>{
 for(const st of ['PENDING','COMPLETED','FAILED'])await withBank(signed({state:st}),async(f,seen)=>{assert.equal(await makeHttpAdapter(env,f)!.status('BNK-77'),st);assert.equal(seen[0].url,'/v1/transfers/BNK-77');assert.equal(seen[0].method,'GET')});
 await withBank(signed({state:'DONE'}),async(f)=>{await assert.rejects(makeHttpAdapter(env,f)!.status('BNK-77'),/PARTNER_BAD_STATUS/)});
 await assert.rejects(makeHttpAdapter(env)!.status('../etc/passwd'),/PARTNER_BAD_REF/)});

test('دروازهٔ هویت: غیرفعال، تأیید، رد، تأییدنشده، و اتصال برقرارنبودن',()=>{
 assert.deepEqual(requiredParties(''),[]);assert.deepEqual(requiredParties('sender, receiver,x'),['SENDER','RECEIVER']);
 assert.deepEqual(govIdentityBlocks([],[],false),[]);
 const k=exchangeKind('IDENTITY_INQUIRY','SENDER');
 assert.deepEqual(govIdentityBlocks(['SENDER'],[{kind:k,status:'CONFIRMED'}],true),[]);
 assert.match(govIdentityBlocks(['SENDER'],[{kind:k,status:'REJECTED'}],true)[0],/رد شد/);
 assert.match(govIdentityBlocks(['SENDER'],[{kind:k,status:'UNCONFIRMED'}],true)[0],/تأیید نشده/);
 assert.match(govIdentityBlocks(['SENDER'],[],false)[0],/NOT CONNECTED/);
 assert.match(govIdentityBlocks(['SENDER'],[],true)[0],/تأیید نشده/);
 assert.equal(govIdentityBlocks(['SENDER','RECEIVER'],[{kind:k,status:'CONFIRMED'}],true).length,1);
 assert.equal(govIdentityBlocks(['SENDER'],[{kind:exchangeKind('IDENTITY_INQUIRY','RECEIVER'),status:'CONFIRMED'}],true).length,1);
 assert.equal(transferExchangeRef('abc'),'transfer:abc')});
test('wiring ایستا: دروازه و reconcile در مسیر مالی هستند',async()=>{
 const {readFileSync}=await import('node:fs');const t=readFileSync(new URL('../app/api/admin/transfers/route.ts',import.meta.url),'utf8');
 assert.ok(t.includes('govIdentityBlocks('));assert.ok(t.includes("b.action==='reconcile'"));assert.ok(t.includes("where:{id:t.id,status:'SUBMITTED'},data:{status:st}"));
 const g=readFileSync(new URL('../app/api/admin/transfers/gov-inquiry/route.ts',import.meta.url),'utf8');assert.ok(g.includes("'transfer.identity.view'")&&g.includes('performExchange('))});
