import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { SERVICE_SCHEMAS } from '../lib/forms.ts';
import { SERVICE_DOC_SLOTS, DOC_LABEL_FA, slotsFor } from '../lib/service-docs-core.ts';
import { serviceDocumentPresentation } from '../lib/service-catalog-presentation.ts';
const registrySource = readFileSync(new URL('../lib/official-forms/registry.ts', import.meta.url), 'utf8');
const OFFICIAL_FORM_CODES = [...registrySource.matchAll(/^  ([A-Z][A-Z0-9_]*): \{/gm)].map(m => m[1]);

const SEEDED_CODES = [
  'PASSPORT','TAZKIRA','ATTESTATION','POWER_OF_ATTORNEY','BIRTH','MARRIAGE','VISA','STUDENT',
  'IDENTITY_VERIFY','IDENTITY_VERIFY_SPECIAL','TAZKIRA_ABSENTEE','STUDENT_TRAVEL_DOC',
  'BANK_ACCOUNT','MONEY_TRANSFER','OTHER'
];

test('هر خدمت فعال seed دارای schema و چک‌لیست مدارک است', () => {
  for (const code of SEEDED_CODES) {
    assert.ok(SERVICE_SCHEMAS[code], `missing form schema: ${code}`);
    assert.ok(SERVICE_DOC_SLOTS[code], `missing document checklist: ${code}`);
    for (const slot of SERVICE_DOC_SLOTS[code]) assert.ok(DOC_LABEL_FA[slot.category], `${code}: missing label ${slot.category}`);
  }
});

test('فرم‌های رسمی نقشه‌دار به خدمت و چک‌لیست شناخته‌شده متصل‌اند', () => {
  for (const code of OFFICIAL_FORM_CODES.filter(code => SEEDED_CODES.includes(code))) {
    assert.ok(SERVICE_SCHEMAS[code], `official form without online schema: ${code}`);
    assert.ok(SERVICE_DOC_SLOTS[code], `official form without document checklist: ${code}`);
  }
});

test('مدرک عکس تذکره با فرم رسمی هم‌راستا است', () => {
  assert.equal(slotsFor('TAZKIRA').find(x => x.category === 'PHOTO')?.required, true);
});

test('فرم سند سفر دانشجویی با مدرک هویتی اصلی آمایش هماهنگ است', () => {
  const idDoc = SERVICE_SCHEMAS.STUDENT_TRAVEL_DOC.find(x => x.key === 'idDoc');
  assert.deepEqual(idDoc?.options, ['پاسپورت', 'وکالت‌نامه']);
  assert.equal(slotsFor('STUDENT_TRAVEL_DOC').find(x => x.category === 'AMAYESH')?.required, true);
  assert.equal(slotsFor('STUDENT_TRAVEL_DOC').find(x => x.category === 'UNIVERSITY_LETTER')?.required, true);
  assert.ok(SERVICE_DOC_SLOTS.STUDENT_TRAVEL_DOC.some(x => x.category === 'PASSPORT' && x.requiredWhen?.key === 'idDoc'));
  assert.ok(SERVICE_DOC_SLOTS.STUDENT_TRAVEL_DOC.some(x => x.category === 'POA_DOC' && x.requiredWhen?.key === 'idDoc'));
  assert.equal(slotsFor('STUDENT_TRAVEL_DOC').find(x => x.category === 'STUDENT_CARD')?.required, true);
});

test('تمام شرط‌های مدارک به فیلد واقعی فرم متصل‌اند و گزینهٔ شرط در فرم وجود دارد', () => {
  for (const code of SEEDED_CODES) {
    const fields = SERVICE_SCHEMAS[code];
    for (const slot of SERVICE_DOC_SLOTS[code]) {
      if (!slot.requiredWhen) continue;
      const field = fields.find(x => x.key === slot.requiredWhen!.key);
      assert.ok(field, `${code}: missing condition field ${slot.requiredWhen.key}`);
      if (field?.options) for (const value of slot.requiredWhen!.in) assert.ok(field.options.includes(value), `${code}: condition value ${value} missing from ${field.key}`);
    }
  }
});

test('کارت خدمات و جدول تعرفه از یک قرارداد مدارک استفاده می‌کنند', () => {
  for (const code of SEEDED_CODES) {
    const card = serviceDocumentPresentation(code);
    const expected = slotsFor(code, {}).filter(x => x.required && x.category !== 'PAYMENT_RECEIPT' && x.category !== 'SIGNED_FORM').map(x => x.label);
    assert.deepEqual(card.requiredDocuments.map(x => x.label), expected, code);
    assert.equal(card.requirementsText, expected.join('، '), code);
  }
});
