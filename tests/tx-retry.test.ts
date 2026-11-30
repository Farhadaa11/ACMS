import test from 'node:test';
import assert from 'node:assert/strict';
import {withSerializableRetry,isSerializationConflict,SERIALIZABLE} from '../lib/tx-retry';
const conflict=()=>Object.assign(new Error('write conflict'),{code:'P2034'});
const noSleep=async()=>{};
test('تعارض P2034 تکرار می‌شود و در نهایت موفق می‌شود',async()=>{
  let n=0;
  const r=await withSerializableRetry(async()=>{if(++n<3)throw conflict();return 'ok'},{sleep:noSleep});
  assert.equal(r,'ok');assert.equal(n,3);
});
test('پس از سقف تلاش، خطای تعارض بالا می‌آید',async()=>{
  let n=0;
  await assert.rejects(withSerializableRetry(async()=>{n++;throw conflict()},{retries:2,sleep:noSleep}),(e:any)=>e.code==='P2034');
  assert.equal(n,3);
});
test('خطاهای دیگر (مثلاً رد منطقی) بدون تکرار بالا می‌آیند',async()=>{
  let n=0;
  await assert.rejects(withSerializableRetry(async()=>{n++;throw new Error('رد')},{sleep:noSleep}),/رد/);
  assert.equal(n,1);
});
test('تشخیص تعارض و سطح انزوا',()=>{
  assert.equal(isSerializationConflict(conflict()),true);
  assert.equal(isSerializationConflict(new Error('x')),false);
  assert.equal(isSerializationConflict(null),false);
  assert.equal(SERIALIZABLE.isolationLevel,'Serializable');
});
