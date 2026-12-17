import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'fs';
import {parseSchema,orderModels} from '../scripts/migrate-order-core';
test('والد قبل از فرزند و بدون چرخه',()=>{
  const ms=parseSchema(`model A {\n id String @id\n bs B[]\n}\nmodel B {\n id String @id\n aId String\n a A @relation(fields:[aId], references:[id])\n}`);
  const r=orderModels(ms);assert.deepEqual(r.order,['A','B']);assert.deepEqual(r.cyclic,[]);
});
test('چرخه و ارجاع به خود تشخیص داده می‌شود',()=>{
  const ms=parseSchema(`model A {\n id String @id\n bId String\n b B @relation(fields:[bId], references:[id])\n}\nmodel B {\n id String @id\n aId String\n a A @relation(fields:[aId], references:[id])\n}\nmodel C {\n id String @id\n pId String?\n p C? @relation(fields:[pId], references:[id])\n}`);
  assert.deepEqual(orderModels(ms).cyclic,['A','B']);
  assert.equal(ms.find(m=>m.name==='C')!.selfRef,true);assert.deepEqual(ms.find(m=>m.name==='C')!.selfFkFields,['pId']);
});
test('اسکیمای واقعی پروژه: همهٔ مدل‌ها ترتیب‌پذیرند',()=>{
  const text=readFileSync(new URL('../prisma/schema.prisma',import.meta.url),'utf8');
  const ms=parseSchema(text);const r=orderModels(ms);
  assert.equal(ms.length,(text.match(/^model /gm)||[]).length);
  assert.equal(r.order.length+r.cyclic.length,ms.length);
  console.log('models',ms.length,'cyclic',r.cyclic.join(',')||'-','selfRef',ms.filter(m=>m.selfRef).map(m=>m.name).join(',')||'-','noId',ms.filter(m=>!m.idField).map(m=>m.name).join(',')||'-');
});
