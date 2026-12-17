import test from 'node:test';
import assert from 'node:assert/strict';
import {applyStatusWith,type Cur} from '../lib/request-workflow-core';
import {makeGuards} from '../lib/portal-guard-core';

const cur:Cur={id:'r1',status:'SUBMITTED',consulateId:'c1',trackingCode:'TRK123',userId:'u1',serviceId:'s1'};
function fakeDb(o:{count?:number;eventFails?:boolean}={}){
  const log:any={updates:[],events:[],lookups:0};
  const tx={consularRequest:{updateMany:async(a:any)=>{log.updates.push(a);return{count:o.count??1}}},
    requestEvent:{create:async(a:any)=>{if(o.eventFails)throw new Error('event failed');log.events.push(a)}}};
  const db={$transaction:async(fn:any)=>fn(tx),service:{findUnique:async()=>{log.lookups++;return{title:'پاسپورت',code:'PASSPORT'}}}};
  return{db,log};
}
test('تغییر وضعیت موفق: قفل خوش‌بینانه، ثبت رویداد، صف اعلان با کلید دقیقه‌ای',async()=>{
  const {db,log}=fakeDb();const calls:any[]=[];
  const ok=await applyStatusWith({db,enqueueStatusChange:async(...a:any[])=>{calls.push(a)},now:()=>120_000*5},cur,'APPROVED','تأیید شد','علی');
  assert.equal(ok,true);
  assert.deepEqual(log.updates[0].where,{id:'r1',status:'SUBMITTED'});assert.deepEqual(log.updates[0].data,{status:'APPROVED'});
  assert.deepEqual(log.events[0].data,{requestId:'r1',status:'APPROVED',fromStatus:'SUBMITTED',consulateId:'c1',message:'تأیید شد',actor:'علی'});
  assert.equal(calls.length,1);assert.equal(calls[0][1],'APPROVED');assert.equal(calls[0][2],'APPROVED:10');
  assert.deepEqual(calls[0][0].service,{title:'پاسپورت',code:'PASSPORT'});assert.equal(calls[0][0].trackingCode,'TRK123');
});
test('تغییر هم‌زمان توسط دیگری: false، بدون رویداد و بدون اعلان',async()=>{
  const {db,log}=fakeDb({count:0});let enq=0;
  const ok=await applyStatusWith({db,enqueueStatusChange:async()=>{enq++}},cur,'APPROVED','m','a');
  assert.equal(ok,false);assert.equal(log.events.length,0);assert.equal(enq,0);assert.equal(log.lookups,0);
});
test('شکست اعلان، تغییر وضعیت موفق را خراب نمی‌کند',async()=>{
  const {db}=fakeDb();
  const ok=await applyStatusWith({db,enqueueStatusChange:()=>Promise.reject(new Error('provider down'))},cur,'REJECTED','m','a');
  assert.equal(ok,true);
});
test('شکست ثبت رویداد داخل تراکنش بالا می‌آید و اعلانی نمی‌رود',async()=>{
  const {db}=fakeDb({eventFails:true});let enq=0;
  await assert.rejects(applyStatusWith({db,enqueueStatusChange:async()=>{enq++}},cur,'APPROVED','m','a'),/event failed/);
  assert.equal(enq,0);
});

const mk=(session:any,profiles:Record<string,string|null>)=>{let lookups=0;
  const g=makeGuards(async()=>session,async id=>{lookups++;return id in profiles?{nationality:profiles[id]}:null});
  return{g,lookups:()=>lookups}};
test('بدون نشست یا غیر شهروند: هر دو نگهبان null و بدون خواندن پروفایل',async()=>{
  for(const s of [null,{id:'a',role:'ADMIN'},{id:'a',role:'SUPER_ADMIN'}]){
    const {g,lookups}=mk(s,{a:'AF'});
    assert.equal(await g.requireAfghanCitizen(),null);assert.equal(await g.requireVisaCitizen(),null);assert.equal(lookups(),0);
  }
});
test('شهروند افغان فقط از نگهبان افغان عبور می‌کند',async()=>{
  const s={id:'u',role:'CITIZEN'};const {g}=mk(s,{u:'AF'});
  assert.equal(await g.requireAfghanCitizen(),s);assert.equal(await g.requireVisaCitizen(),null);
});
test('شهروند غیرافغان فقط از نگهبان ویزا عبور می‌کند',async()=>{
  for(const n of ['IR','OTHER']){const s={id:'u',role:'CITIZEN'};const {g}=mk(s,{u:n});
    assert.equal(await g.requireVisaCitizen(),s,n);assert.equal(await g.requireAfghanCitizen(),null,n)}
});
test('بدون پروفایل یا تابعیت خالی: هر دو نگهبان null (fail-closed)',async()=>{
  for(const p of [{},{u:null},{u:''},{u:'   '}]){const {g}=mk({id:'u',role:'CITIZEN'},p as any);
    assert.equal(await g.requireAfghanCitizen(),null,JSON.stringify(p));assert.equal(await g.requireVisaCitizen(),null,JSON.stringify(p))}
});
test('متن آزاد: نام‌های افغان → فقط افغان؛ ناشناخته → هرگز دسترسی افغان (فقط ویزا)',async()=>{
  for(const n of ['af','Afghanistan','افغانستان']){const s={id:'u',role:'CITIZEN'};const {g}=mk(s,{u:n});
    assert.equal(await g.requireAfghanCitizen(),s,n);assert.equal(await g.requireVisaCitizen(),null,n)}
  for(const n of ['XX','Pakistan','پاکستان']){const s={id:'u',role:'CITIZEN'};const {g}=mk(s,{u:n});
    assert.equal(await g.requireAfghanCitizen(),null,n);assert.equal(await g.requireVisaCitizen(),s,n)}
});
test('تابعیت از پروفایل خوانده می‌شود نه از ادعای داخل نشست',async()=>{
  const s={id:'u',role:'CITIZEN',nationality:'AF'} as any;const {g}=mk(s,{u:'IR'});
  assert.equal(await g.requireAfghanCitizen(),null);assert.equal(await g.requireVisaCitizen(),s);
});
