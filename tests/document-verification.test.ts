import test from 'node:test'; import assert from 'node:assert/strict';
import {decideVerification, expectationForCategory, verifyUploadedDocument, wrongDocumentMessageFa} from '../lib/document-verification';

test('نگاشت دسته‌ها: انواع سخت‌گیرانه و غیرشمول', () => {
  assert.deepEqual(expectationForCategory('PASSPORT'), {expected:'PASSPORT', accepted:['PASSPORT'], strict:true});
  assert.equal(expectationForCategory('TAZKIRA')?.accepted.includes('PASSPORT'), true);
  assert.equal(expectationForCategory('AMAYESH')?.expected, 'RESIDENCE_DOC');
  assert.equal(expectationForCategory('STUDENT_CARD')?.strict, false);
  assert.equal(expectationForCategory('PAYMENT_RECEIPT'), null);
  assert.equal(expectationForCategory('SIGNED_FORM'), null);
  assert.equal(expectationForCategory('DOCUMENT'), null);
});

test('تصمیم: تطابق، نوع اشتباه قطعی، و نامطمئن', () => {
  assert.equal(decideVerification('PASSPORT', {state:'MATCH', detectedType:'PASSPORT', confidence:0.97}).state, 'MATCH');
  assert.equal(decideVerification('PASSPORT', {state:'WRONG_DOCUMENT', detectedType:'TAZKIRA', confidence:0.9}).state, 'WRONG_DOCUMENT');
  assert.equal(decideVerification('PASSPORT', {state:'NEEDS_REVIEW', detectedType:'UNKNOWN', confidence:0.1}).state, 'NEEDS_REVIEW');
  assert.equal(decideVerification('PASSPORT', {state:'NEEDS_REVIEW', detectedType:'TAZKIRA', confidence:0.5}).state, 'NEEDS_REVIEW'); // اطمینان پایین هرگز رد قطعی نیست
  assert.equal(decideVerification('STUDENT_CARD', {state:'WRONG_DOCUMENT', detectedType:'PASSPORT', confidence:0.95}).state, 'NEEDS_REVIEW'); // غیرسخت‌گیرانه رد نمی‌کند
});

test('دستهٔ تذکره پاسپورت را می‌پذیرد (راهنمای خدمت: تذکره یا پاسپورت)', () => {
  assert.equal(decideVerification('TAZKIRA', {state:'WRONG_DOCUMENT', detectedType:'PASSPORT', confidence:0.97}).state, 'MATCH');
  assert.equal(decideVerification('TAZKIRA', {state:'WRONG_DOCUMENT', detectedType:'MARRIAGE_CERT', confidence:0.9}).state, 'WRONG_DOCUMENT');
});

test('کیفیت و خطای پردازش از سرویس حفظ می‌شوند', () => {
  assert.equal(decideVerification('PASSPORT', {state:'IMAGE_QUALITY_FAILED', detectedType:'PASSPORT', confidence:0.9}).state, 'IMAGE_QUALITY_FAILED');
  assert.equal(decideVerification('PASSPORT', {state:'PROCESSING_FAILED'}).state, 'PROCESSING_FAILED');
  assert.equal(decideVerification('PAYMENT_RECEIPT', {state:'MATCH', detectedType:'PASSPORT', confidence:0.9}).state, 'NOT_APPLICABLE');
});

test('پیام فارسی نوع اشتباه برای پاسپورت مشخص است', () => {
  assert.match(wrongDocumentMessageFa('PASSPORT'), /پاسپورت/);
  assert.ok(wrongDocumentMessageFa('WHATEVER').length > 10);
});

const fakeFetch = (payload: unknown, ok = true) => (async () => ({
  ok,
  headers: { get: () => null },
  json: async () => payload,
})) as unknown as typeof fetch;

test('بدون پیکربندی سرویس: NOT_CONFIGURED و هیچ تماسی نیست', async () => {
  let called = false;
  const r = await verifyUploadedDocument(Buffer.from('x'), 'image/jpeg', 'PASSPORT', {
    env: {}, fetchFn: (async () => { called = true; throw new Error('should not call'); }) as unknown as typeof fetch,
  });
  assert.equal(r.state, 'NOT_CONFIGURED'); assert.equal(called, false);
});

test('دستهٔ غیرشمول تماس نمی‌گیرد', async () => {
  const r = await verifyUploadedDocument(Buffer.from('x'), 'image/jpeg', 'SIGNED_FORM', { env: { ACMS_DOCREC_URL: 'http://docrec:8000' } });
  assert.equal(r.state, 'NOT_APPLICABLE');
});

test('تماس واقعی با fetch جعلی: هدر Bearer و expectedType از نگاشت سرور', async () => {
  let seenUrl = ''; let seenAuth = ''; let seenExpected: string | null = null;
  const fetchFn = (async (url: string, init: any) => {
    seenUrl = String(url); seenAuth = init.headers.authorization || '';
    seenExpected = init.body instanceof FormData ? String(init.body.get('expectedType')) : null;
    return { ok: true, headers: { get: () => null }, json: async () => ({ state:'WRONG_DOCUMENT', detectedType:'TAZKIRA', confidence:0.92 }) };
  }) as unknown as typeof fetch;
  const r = await verifyUploadedDocument(Buffer.from('img'), 'image/jpeg', 'PASSPORT', { env: { ACMS_DOCREC_URL: 'http://docrec:8000/', ACMS_DOCREC_SECRET: 's3cret' }, fetchFn });
  assert.equal(r.state, 'WRONG_DOCUMENT'); assert.equal(seenUrl, 'http://docrec:8000/v1/recognize');
  assert.equal(seenAuth, 'Bearer s3cret'); assert.equal(seenExpected, 'PASSPORT');
});

test('خطای شبکه/HTTP سرویس ⇒ PROCESSING_FAILED (fail-closed وقتی تنظیم شده)', async () => {
  const env = { ACMS_DOCREC_URL: 'http://docrec:8000', ACMS_DOCREC_SECRET: 'x' };
  assert.equal((await verifyUploadedDocument(Buffer.from('i'), 'image/jpeg', 'PASSPORT', { env, fetchFn: fakeFetch({}, false) })).state, 'PROCESSING_FAILED');
  const boom = (async () => { throw new Error('ECONNREFUSED'); }) as unknown as typeof fetch;
  assert.equal((await verifyUploadedDocument(Buffer.from('i'), 'image/jpeg', 'PASSPORT', { env, fetchFn: boom })).state, 'PROCESSING_FAILED');
});
