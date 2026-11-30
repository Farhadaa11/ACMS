import test from 'node:test'; import assert from 'node:assert/strict';
import { officialFormFor, formDefFor } from '../lib/official-forms/registry';
import { renderFormHtml } from '../lib/official-forms/overlay-core';

test('تذکره غیابی و تثبیت هویت ویژه فرم رسمی نقشه‌دار دارند، نه فرم عمومی', () => {
  for (const code of ['TAZKIRA_ABSENTEE', 'IDENTITY_VERIFY_SPECIAL']) {
    const d = officialFormFor(code)!;
    assert.ok(d, code); assert.ok(!formDefFor(code).generic, code);
    assert.equal(d.signature, 'REQUIRED'); assert.equal(d.spec.pages.length, 6);
  }
  assert.equal(officialFormFor('TAZKIRA_ABSENTEE')!.spec.code, 'tazkira');
  assert.equal(officialFormFor('IDENTITY_VERIFY_SPECIAL')!.spec.code, 'identity_confirmation');
});
test('تذکره غیابی: خویشاوند درجه یک در جدول اعضای خانواده و نوع درخواست «جدید»', () => {
  const d = officialFormFor('TAZKIRA_ABSENTEE')!;
  const p = d.prefill!({ relRelation: 'برادر', relName: 'الف ب', relTazkira: '123456' });
  assert.deepEqual(p.values, { appType: 'new' });
  assert.deepEqual(p.rows!.family, [{ name: 'الف ب', relation: 'برادر', idNo: '123456' }]);
  const html = renderFormHtml(d.spec, { appType: 'new' }, { pages: [0, 1], rows: p.rows });
  assert.ok(html.includes('123456') && html.includes('class="ck"'));
  assert.deepEqual(d.prefill!({}).rows!.family, []);   // بدون اطلاعات خویشاوند ⇒ ردیف خالی ساخته نمی‌شود
});
test('تثبیت هویت ویژه: اقارب/شاهد و شمارهٔ مدرک بر اساس نوع مدرک', () => {
  const d = officialFormFor('IDENTITY_VERIFY_SPECIAL')!;
  const p = d.prefill!({ docType: 'پاسپورت', docNo: 'P1', famName: 'ج', famRelation: 'پدر', witnessName: 'ش', witnessFather: 'پ', witnessIdNo: '9', birth: '2000-01-01' });
  assert.equal(p.values!.passportNo, 'P1'); assert.equal(p.values!.tazkiraNo, undefined); assert.equal(p.values!.dob, '2000-01-01');
  assert.deepEqual(p.rows!.relatives, [{ name: 'ج', relation: 'پدر' }]);
  assert.deepEqual(p.rows!.witnesses, [{ name: 'ش', father: 'پ', idNo: '9' }]);
});
