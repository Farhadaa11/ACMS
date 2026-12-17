import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const t=readFileSync(new URL('./engines-postgres.integration.test.ts',import.meta.url),'utf8');
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
test('آزمون یکپارچه‌ی موتورها: فقط با فلگ، فقط محلی و فقط روی acms_payment_test',()=>{
 assert.match(t,/ACMS_RUN_PG_ENGINE_INTEGRATION === '1'/);assert.match(t,/'127\.0\.0\.1'/);assert.match(t,/'acms_payment_test'/);
 assert.equal((t.match(/\{ skip: !enabled \}/g)||[]).length,3);});
test('آزمون یکپارچه‌ی موتورها در npm test عمومی نیست و اسکریپت جدا دارد',()=>{
 assert.ok(!pkg.scripts.test.includes('engines-postgres.integration'));assert.equal(pkg.scripts['test:engines:pg'],'tsx --test tests/engines-postgres.integration.test.ts')});
test('سناریوهای الزامی پرامپت پوشش داده شده‌اند',()=>{
 for(const k of ['VERSION_IMMUTABLE','SAME_APPROVER','REASON_REQUIRED','RETURN','REJECT','replay','NO_ELIGIBLE','UNCHANGED','overrideCapacity','BREACHED','EXTENDED','Promise.allSettled'])assert.ok(t.includes(k),k)});
