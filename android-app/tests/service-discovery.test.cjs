const test = require('node:test'); const assert = require('node:assert/strict');
let m; test.before(async () => { m = await import('../src/lib/api/serviceDiscovery.mjs'); });
const S = [{ id: '1', code: 'PASSPORT', title: 'تمدید پاسپورت', description: 'برای اتباع', audience: 'AFGHAN' }, { id: '2', code: 'VISA', title: 'ویزا', audience: 'NON_AFGHAN' }, { id: '3', code: 'ATT', title: 'تصدیق اسناد' }];
test('search matches title, code and description; Arabic/Persian letter variants are equal', () => {
  assert.equal(m.filterServices(S, 'پاسپورت').length, 1); assert.equal(m.filterServices(S, 'visa').length, 1);
  assert.equal(m.filterServices([{ id: 'x', code: 'X', title: 'كتاب' }], 'کتاب').length, 1);
});
test('audience filter uses the real field; services without audience stay visible', () => {
  assert.deepEqual(m.filterServices(S, '', 'AFGHAN').map((s) => s.id), ['1', '3']);
  assert.equal(m.filterServices(S, '', 'ALL').length, 3);
});
test('chunkFields splits into pages and rejects bad sizes', () => {
  assert.deepEqual(m.chunkFields([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]); assert.deepEqual(m.chunkFields([], 4), []); assert.throws(() => m.chunkFields([1], 0));
});
