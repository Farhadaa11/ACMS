import test from 'node:test'; import assert from 'node:assert/strict';
import { genericFormDef } from '../lib/official-forms/generic.ts';
const many = Array.from({ length: 40 }, (_, i) => ({ key: 'f' + i, label: 'فیلد ' + i, type: i % 9 === 0 ? 'textarea' : 'text' }));
test('فرم عمومی: امضای الزامی، بدون عکس، صفحهٔ امضا در آخر', () => {
  const d = genericFormDef('VISA', [{ key: 'purpose', label: 'هدف سفر' }]);
  assert.equal(d.signature, 'REQUIRED'); assert.equal(d.photo, 'NONE'); assert.equal(d.generic, true);
  const keys = d.spec.pages.flatMap(p => p.fields).map(f => ('key' in f ? f.key : ''));
  for (const k of ['serviceTitle', 'applicantName', 'purpose', 'declName', 'declDate', 'signature']) assert.ok(keys.includes(k), k);
  const last = d.spec.pages[d.spec.pages.length - 1].fields.map(f => ('key' in f ? f.key : ''));
  assert.ok(last.includes('signature'));
  assert.equal(d.spec.pages.flatMap(p => p.fields).filter(f => f.kind === 'image').length, 1);
});
test('فیلد اختصاصی خدمت بر فیلد مشترک هم‌کلید مقدم است و تکراری نمی‌شود', () => {
  const d = genericFormDef('X', [{ key: 'fatherName', label: 'نام پدر پدربزرگ' }]);
  const texts = d.spec.pages.flatMap(p => p.fields).filter(f => f.kind === 'text' && f.key === 'fatherName');
  assert.equal(texts.length, 1);
});
test('فیلدهای زیاد به چند صفحه می‌روند؛ هیچ فیلدی خارج از صفحه نیست؛ همهٔ زبان‌ها همان صفحه‌ها', () => {
  const d = genericFormDef('BIG', many);
  assert.ok(d.spec.pages.length > 1);
  for (const pg of d.spec.pages) for (const f of pg.fields) if (f.kind === 'text' || f.kind === 'label') assert.ok(f.y > 0 && f.y < 842, JSON.stringify(f));
  for (const k of many.map(m => m.key)) assert.ok(d.spec.pages.some(p => p.fields.some(f => 'key' in f && f.key === k)), k);
  assert.deepEqual(d.langPages.dari, d.spec.pages.map((_, i) => i)); assert.deepEqual(d.langPages.english, d.langPages.dari);
});
test('فیلدهای رزروشدهٔ امضا و عکس از فرم عمومی حذف می‌شوند (امضا فقط از رکورد تأییدشده)', () => {
  const d = genericFormDef('Y', [{ key: 'signature', label: 'امضا' }, { key: 'photo', label: 'عکس' }]);
  assert.equal(d.spec.pages.flatMap(p => p.fields).filter(f => 'key' in f && f.key === 'photo').length, 0);
  assert.equal(d.spec.pages.flatMap(p => p.fields).filter(f => 'key' in f && f.key === 'signature').length, 1);
});
