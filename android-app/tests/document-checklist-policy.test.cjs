const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateDocumentChecklist } = require('../src/lib/api/documentChecklistPolicy.mjs');

test('required checklist is ready only when all required documents are approved', () => {
  const result = evaluateDocumentChecklist([
    { code: 'PASSPORT', required: true, status: 'approved' },
    { code: 'PHOTO', required: true, status: 'approved' },
    { code: 'OPTIONAL_NOTE', required: false, status: 'missing' },
  ]);
  assert.equal(result.canSubmit, true);
  assert.equal(result.requiredCount, 2);
  assert.equal(result.approvedCount, 2);
});

test('missing and rejected required documents block submission', () => {
  const result = evaluateDocumentChecklist([
    { code: 'PASSPORT', required: true, status: 'approved' },
    { code: 'PHOTO', required: true, status: 'rejected' },
    { code: 'ID', required: true, status: 'missing' },
  ]);
  assert.equal(result.canSubmit, false);
  assert.deepEqual(result.missingCodes, ['PHOTO', 'ID']);
});

test('uploaded and under-review required documents are pending, not approved', () => {
  const result = evaluateDocumentChecklist([
    { code: 'PASSPORT', required: true, status: 'uploaded' },
    { code: 'PHOTO', required: true, status: 'under_review' },
  ]);
  assert.equal(result.canSubmit, false);
  assert.deepEqual(result.pendingCodes, ['PASSPORT', 'PHOTO']);
});

test('optional rejected documents do not block required checklist', () => {
  const result = evaluateDocumentChecklist([
    { code: 'PASSPORT', required: true, status: 'approved' },
    { code: 'OPTIONAL', required: false, status: 'rejected' },
  ]);
  assert.equal(result.canSubmit, true);
  assert.deepEqual(result.optionalRejectedCodes, ['OPTIONAL']);
});

test('empty or malformed checklist is rejected and empty list cannot submit', () => {
  assert.equal(evaluateDocumentChecklist([]).canSubmit, false);
  assert.throws(() => evaluateDocumentChecklist([{ code: 'X', required: 'yes', status: 'approved' }]), /DOCUMENT_CHECKLIST_ITEM_INVALID/);
});

test('duplicate checklist codes are rejected', () => {
  assert.throws(() => evaluateDocumentChecklist([
    { code: 'PHOTO', required: true, status: 'approved' },
    { code: 'PHOTO', required: false, status: 'missing' },
  ]), /DOCUMENT_CHECKLIST_DUPLICATE/);
});
