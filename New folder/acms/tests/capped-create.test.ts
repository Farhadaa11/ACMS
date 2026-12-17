import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'fs';import path from 'path';
import {createWithinCap} from '../lib/capped-create';
import {DICT} from '../lib/i18n/dict';

// مدل «تعارض خوش‌بینانه» (جای PostgreSQL را نمی‌گیرد): تراکنش روی نسخهٔ لحظهٔ شروع کار می‌کند و اگر تا پایان کسی نوشته باشد، P2034 می‌دهد.
function fakeDb(){
  const rows:string[]=[];let version=0;
  const client={async $transaction<R>(fn:(tx:any)=>Promise<R>){
    const start=version;
    const tx={rows:[...rows],add(v:string){tx.rows.push(v);tx.wrote=true},wrote:false} as any;
    const r=await fn(tx);await new Promise(r=>setImmediate(r)); // فرصت دادن به تراکنش‌های هم‌زمان
    if(tx.wrote){if(version!==start)throw Object.assign(new Error('conflict'),{code:'P2034'});rows.length=0;rows.push(...tx.rows);version++}
    return r}};
  return{client,rows};
}
const run=(c:any,i:number,cap:number)=>createWithinCap(c,async(tx:any)=>tx.rows.length,async(tx:any)=>{tx.add('d'+i);return i},cap);

test('هم‌زمانی: ۱۰ بارگذاری با سقف ۳ → دقیقاً ۳ رکورد و بقیه CAP',async()=>{
  const {client,rows}=fakeDb();
  const res=await Promise.all(Array.from({length:10},(_,i)=>run(client,i,3)));
  assert.equal(res.filter(r=>r.ok).length,3);assert.equal(res.filter(r=>!r.ok).length,7);assert.equal(rows.length,3)});

test('الگوی قدیمی (شمارش سپس درج بدون تراکنش) از سقف عبور می‌کند — باگ بازتولید می‌شود',async()=>{
  const rows:string[]=[];
  await Promise.all(Array.from({length:10},async(_,i)=>{const n=rows.length;await new Promise(r=>setImmediate(r));if(n<3)rows.push('d'+i)}));
  assert.ok(rows.length>3)});

test('زیر سقف: موفق و مقدار create برگردانده می‌شود؛ خطای غیر P2034 بالا می‌رود',async()=>{
  const {client}=fakeDb();const r=await run(client,7,3);assert.deepEqual(r,{ok:true,value:7});
  await assert.rejects(createWithinCap(client,async()=>0,async()=>{throw new Error('boom')},3),/boom/)});

test('سیم‌کشی: هر دو مسیر مدارک از createWithinCap استفاده می‌کنند و فایل یتیم را پاک می‌کنند',()=>{
  for(const f of ['app/api/account/identity-docs/route.ts','app/api/account/family/[id]/documents/route.ts']){
    const s=readFileSync(path.resolve(__dirname,'..',f),'utf8');
    assert.ok(s.includes('createWithinCap('),f);assert.ok(s.includes('if(!made.ok){await removeStored(storedName)'),f);
    assert.ok(s.includes('isSerializationConflict(e))return fail('),f)}});
test('پیام ۴۰۹ تعارض ترجمه دارد',()=>{const e=(DICT as any)['تعارض هم‌زمان در ثبت مدرک؛ لطفاً دوباره تلاش کنید.'];assert.ok(e?.ps&&e?.en)});


test('قفل اختیاری دامنه داخل تراکنش و پیش از شمارش/درج اجرا می‌شود',async()=>{
 const events:string[]=[];
 const client:any={$transaction:async(fn:any)=>fn({})};
 const result=await createWithinCap(client,async()=>{events.push('count');return 0},async()=>{events.push('create');return 'ok'},3,async()=>{events.push('lock')});
 assert.deepEqual(result,{ok:true,value:'ok'});
 assert.deepEqual(events,['lock','count','create']);
});
