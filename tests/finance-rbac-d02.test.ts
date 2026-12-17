// D-02 (owner-approved) finance isolation regression tests.
// FINANCE may see invoices, amounts, payment status/references and payment receipts only.
// It must never receive identity documents, photos, signed forms, face captures,
// form field values, phone/national ID, or event messages from any API surface.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { categoryVisibleTo, FINANCE_VISIBLE_CATEGORIES, DOC_CATEGORIES, SYSTEM_DOC_CATEGORIES } from '../lib/service-docs-core.ts';

const root = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

test('D-02: FINANCE_VISIBLE_CATEGORIES is receipt-only', () => {
  assert.deepEqual([...FINANCE_VISIBLE_CATEGORIES], ['PAYMENT_RECEIPT']);
});

test('D-02: FINANCE is denied every identity/biometric/form category at the core gate', () => {
  for (const c of [...DOC_CATEGORIES, ...SYSTEM_DOC_CATEGORIES]) {
    const expected = c === 'PAYMENT_RECEIPT';
    assert.equal(categoryVisibleTo('FINANCE', c), expected, `FINANCE/${c}`);
  }
  for (const denied of ['PASSPORT', 'TAZKIRA', 'PHOTO', 'FACE_CAPTURE', 'SIGNED_FORM', 'PREV_PASSPORT', 'RELATIVE_ID', 'WITNESS_ID', 'BIRTH_CERT']) {
    assert.equal(categoryVisibleTo('FINANCE', denied), false, denied);
  }
});

test('D-02: non-FINANCE roles keep full category visibility', () => {
  for (const role of ['CITIZEN', 'SUPER_ADMIN', 'CONSULAR_ADMIN', 'OFFICER', 'DEPT_MANAGER']) {
    assert.equal(categoryVisibleTo(role, 'PASSPORT'), true, role);
    assert.equal(categoryVisibleTo(role, 'PAYMENT_RECEIPT'), true, role);
  }
});

test('D-02 wiring: finance case route role-splits and whitelists FINANCE fields', () => {
  const src = read('app/api/admin/finance/case/route.ts');
  assert.match(src, /a\.role==='FINANCE'/);
  assert.match(src, /financeView:true/);
  assert.match(src, /faceCapture:null/);
  // Whitelisted request fields only in the finance branch (no phone/nationalIdMasked/identityReview/notes).
  const finBranch = src.slice(src.indexOf("a.role==='FINANCE'"), src.indexOf('return NextResponse.json({', src.indexOf("a.role==='FINANCE'")));
  assert.doesNotMatch(finBranch, /phone|nationalId|identityReview|r\.notes|formData/);
  assert.doesNotMatch(finBranch, /\.\.\.r\b|events:r\.events\}/);
});

test('D-02 wiring: staff case-sheet print excludes FINANCE role', () => {
  const src = read('app/api/admin/requests/print/route.ts');
  const rolesLine = src.split('\n').find(l => l.includes('const ROLES=')) || '';
  assert.doesNotMatch(rolesLine, /FINANCE/);
});

test('D-02 wiring: full service-form route rejects FINANCE before rendering values (invoice sheet stays available)', () => {
  const src = read('app/api/requests/form/route.ts');
  const guardIdx = src.indexOf("s.role==='FINANCE'");
  const valuesIdx = src.indexOf('JSON.parse(full.formData');
  assert.ok(guardIdx > -1 && valuesIdx > -1 && guardIdx < valuesIdx, 'FINANCE guard must precede formData rendering');
  assert.match(src, /part.*invoice/);
});

test('D-02 wiring: progress route filters FINANCE missing-docs and hides the full-form PDF link', () => {
  const src = read('app/api/requests/progress/route.ts');
  assert.match(src, /missing\.filter\(m=>categoryVisibleTo\(s\.role,m\.category\)\)/);
  assert.match(src, /s\.role==='FINANCE'\?\[\]:/);
});

test('D-02 wiring: admin request list whitelists FINANCE rows', () => {
  const src = read('app/api/admin/requests/route.ts');
  assert.match(src, /u\.role==='FINANCE'/);
  const finIdx = src.indexOf("u.role==='FINANCE'");
  const rowSlice = src.slice(finIdx, finIdx + 600);
  assert.doesNotMatch(rowSlice, /formData|r\.phone|nationalId|identityReview/);
});

test('D-02 wiring: document upload by FINANCE is receipt-only', () => {
  const src = read('app/api/documents/route.ts');
  assert.match(src, /s\.role==='FINANCE'&&category!=='PAYMENT_RECEIPT'/);
});
