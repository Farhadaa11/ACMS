const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCaseProgress, safeDocumentPath } = require('../src/lib/api/caseProgressContract.mjs');
const valid = { trackingCode: 'ACMS-12345', serviceTitle: 'Passport', status: 'PENDING', paymentStatus: 'UNPAID', canProceedToPayment: false, missingDocs: [{category:'PHOTO',label:'Photo',state:'missing'}], pdfs:[{key:'form',label:'Application form',href:'/api/requests/form?id=abc123'}] };
test('accepts the backend progress response shape', () => { const parsed = parseCaseProgress(valid); assert.equal(parsed.trackingCode, valid.trackingCode); assert.equal(parsed.pdfs.length, 1); });
test('accepts and preserves only valid status-event fields for the real timeline', () => {
  const parsed = parseCaseProgress({...valid, events:[{status:'SUBMITTED',createdAt:'2026-02-20T12:30:00.000Z'}]});
  assert.deepEqual(parsed.events, [{status:'SUBMITTED',createdAt:'2026-02-20T12:30:00.000Z'}]);
});
test('rejects empty or malformed progress payload', () => { assert.throws(() => parseCaseProgress(null)); assert.throws(() => parseCaseProgress({trackingCode:'',serviceTitle:'Passport'})); });
test('rejects incorrect optional field types', () => { assert.throws(() => parseCaseProgress({...valid,canProceedToPayment:'yes'})); assert.throws(() => parseCaseProgress({...valid,status:4})); });
test('rejects oversized arrays', () => { assert.throws(() => parseCaseProgress({...valid,missingDocs:Array(101).fill(valid.missingDocs[0])})); });
test('rejects malformed, unsafe, and oversized timeline events', () => {
  assert.throws(() => parseCaseProgress({...valid,events:[{status:'UNDER_REVIEW',createdAt:'not-a-date'}]}));
  assert.throws(() => parseCaseProgress({...valid,events:[{status:'UNDER_REVIEW\n',createdAt:'2026-02-20T12:30:00.000Z'}]}));
  assert.throws(() => parseCaseProgress({...valid,events:Array(51).fill({status:'SUBMITTED',createdAt:'2026-02-20T12:30:00.000Z'})}));
});
test('rejects unsafe document links in response', () => { for (const href of ['https://evil.example/x','//evil.example/x','/api/../../secret','/api/%252e%252e/secret','/api\\admin']) assert.throws(() => safeDocumentPath(href)); });
test('allows same-origin API document paths and query strings', () => { assert.equal(safeDocumentPath('/api/documents/abc?view=1'), '/api/documents/abc?view=1'); });
test('rejects control characters in user-visible progress fields', () => {
  assert.throws(() => parseCaseProgress({...valid, trackingCode: 'ACMS-123\n456'}));
  assert.throws(() => parseCaseProgress({...valid, serviceTitle: 'Passport\u0000'}));
  assert.throws(() => parseCaseProgress({...valid, status: 'APPROVED\u007f'}));
  assert.throws(() => parseCaseProgress({...valid, missingDocs: [{category:'PHOTO',label:'Photo\u0001',state:'missing'}]}));
  assert.throws(() => parseCaseProgress({...valid, pdfs: [{key:'form',label:'Application\u0002',href:'/api/form'}]}));
});
test('rejects duplicate missing-document categories', () => {
  const duplicated = {...valid, missingDocs:[{category:'PHOTO',label:'Photo',state:'missing'},{category:'photo',label:'Photo copy',state:'missing'}]};
  assert.throws(() => parseCaseProgress(duplicated), /مدرک تکراری/);
});
test('rejects blank missing-document metadata', () => {
  assert.throws(() => parseCaseProgress({...valid, missingDocs:[{category:' ',label:'Photo',state:'missing'}]}));
  assert.throws(() => parseCaseProgress({...valid, missingDocs:[{category:'PHOTO',label:' ',state:'missing'}]}));
});
test('rejects duplicate downloadable document keys', () => {
  const duplicated = {...valid, pdfs:[{key:'form',label:'Application',href:'/api/form'},{key:'FORM',label:'Duplicate',href:'/api/form2'}]};
  assert.throws(() => parseCaseProgress(duplicated), /کلید سند تکراری/);
});
test('rejects blank downloadable document keys or labels', () => {
  assert.throws(() => parseCaseProgress({...valid, pdfs:[{key:' ',label:'Form',href:'/api/form'}]}));
  assert.throws(() => parseCaseProgress({...valid, pdfs:[{key:'form',label:' ',href:'/api/form'}]}));
});
