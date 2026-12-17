import { test } from 'node:test';
import assert from 'node:assert';
import {
  normalizeDigits, normalizeFaText, nameKey, numberKey, jalaliToGregorian,
  parsePrintedDate, readabilityFromBlur, classifyDocument, extractFields,
  acceptedFields, tryParseMrz, ocrThresholds, type ExtractedField,
} from '../lib/identity/ocr-extract';
import { compareFields, compareOne, comparisonToBoolean, reconcileReceipt } from '../lib/identity/document-compare';
import { ocrEndpoint, ocrTimeoutMs, langHintFor } from '../lib/identity/ocr-client';
import { processDocumentBytes } from '../lib/identity/document-ocr';
import { citizenOcrSummary, sealOcrData, openOcrData } from '../lib/identity/ocr-persist';
import type { OcrLine } from '../lib/identity/ocr-client';

const line = (text: string, confidence = 0.95, bbox: OcrLine['bbox'] = null): OcrLine => ({ text, confidence, bbox });
const ENV: NodeJS.ProcessEnv = {};

test('digit and Persian normalization', () => {
  assert.equal(normalizeDigits('۱۲۳٤٥'), '12345');
  assert.equal(normalizeFaText('محمد على  كريم'), 'محمد علی کریم');
  assert.equal(nameKey('Mohammad Ali Ahmadi'), nameKey('mohammad-ali ahmadi'));
  assert.equal(nameKey('محمد علی احمدی'), nameKey('محمد على احمدى'));
  assert.equal(numberKey('Z-1234 5678'), 'Z12345678');
});

test('jalali conversion and printed dates', () => {
  assert.equal(jalaliToGregorian('1400/01/01'), '2021-03-21');
  assert.equal(parsePrintedDate('1400/01/01'), '2021-03-21');
  assert.equal(parsePrintedDate('15 MAR 1990'), '1990-03-15');
  assert.equal(parsePrintedDate('1990-03-15'), '1990-03-15');
  assert.equal(parsePrintedDate('not a date'), null);
  assert.equal(jalaliToGregorian('1990/01/01'), null);
});

test('readability thresholds', () => {
  assert.equal(readabilityFromBlur(5.4), 'UNREADABLE');
  assert.equal(readabilityFromBlur(50), 'POOR');
  assert.equal(readabilityFromBlur(120), 'GOOD');
  assert.equal(readabilityFromBlur(undefined), 'UNKNOWN');
});

test('classification: passport / tazkira / receipt / unknown', () => {
  const passport = [line('PASSPORT'), line('P<AFGAHMADI<<MOHAMMAD<ALI<<<<<<<<<<<<<<<<<<<'), line('Z123456789AFG9003152M3003150<<<<<<<<<<<<<<08')];
  assert.equal(classifyDocument(passport).category, 'PASSPORT');
  const tazkira = [line('تذکره الکترونیکی'), line('نام پدر'), line('123456789012')];
  assert.equal(classifyDocument(tazkira).category, 'TAZKIRA');
  const receipt = [line('RECEIPT'), line('Trace Number: ABC123'), line('Amount: 1000')];
  assert.equal(classifyDocument(receipt).category, 'PAYMENT_RECEIPT');
  assert.equal(classifyDocument([line('hello')]).category, 'UNKNOWN');
});

test('passport visual extraction', () => {
  const lines = [
    line('Surname: AHMADI', 0.98),
    line('Given Names: MOHAMMAD ALI', 0.97),
    line('Document No: Z12345678', 0.96),
    line('Date of Birth: 15 MAR 1990', 0.95),
    line('Nationality: AFG', 0.94),
  ];
  const out = extractFields(lines, 'PASSPORT');
  const byName = Object.fromEntries(out.fields.map((f) => [f.name, f]));
  assert.equal(byName.fullName?.value, 'MOHAMMAD ALI AHMADI');
  assert.equal(byName.documentNumber?.value, 'Z12345678');
  assert.equal(byName.birthDate?.value, '1990-03-15');
  assert.equal(byName.nationality?.value, 'AFG');
});

test('valid TD3 MRZ parses and supplements fields', () => {
  const lines = [
    line('P<AFGAHMADI<<MOHAMMAD<ALI<<<<<<<<<<<<<<<<<<<', 0.99),
    line('Z123456789AFG9003152M3003150<<<<<<<<<<<<<<08', 0.99),
  ];
  const mrz = tryParseMrz(lines);
  assert.ok(mrz, 'MRZ should be found');
  assert.equal(mrz!.surname, 'AHMADI');
  assert.equal(mrz!.docNumber, 'Z12345678');
});

test('tazkira label extraction (sequential layout, Jalali birth date)', () => {
  const lines = [
    line('نام', 0.96), line('محمد علی احمدی', 0.95),
    line('نام پدر', 0.96), line('عبدالکریم', 0.94),
    line('شماره تذکره', 0.97), line('123456789012', 0.96),
    line('تاریخ تولد', 0.95), line('1400/01/01', 0.94),
  ];
  const out = extractFields(lines, 'TAZKIRA');
  const byName = Object.fromEntries(out.fields.map((f) => [f.name, f]));
  assert.equal(byName.fullName?.value, 'محمد علی احمدی');
  assert.equal(byName.fatherName?.value, 'عبدالکریم');
  assert.equal(byName.documentNumber?.value, '123456789012');
  assert.equal(byName.birthDate?.normalized, '2021-03-21');
});

test('receipt field extraction', () => {
  const lines = [
    line('Amount: 1200000 IRR', 0.99),
    line('Date: 2026/12/01', 0.98),
    line('Trace Number: TRX123456', 0.97),
    line('Bank: Mellat', 0.96),
  ];
  const out = extractFields(lines, 'PAYMENT_RECEIPT');
  const byName = Object.fromEntries(out.fields.map((f) => [f.name, f]));
  assert.equal(byName.amount?.value, '1200000');
  assert.equal(byName.amountCurrency?.value, 'IRR');
  assert.equal(byName.paymentDate?.value, '2026-12-01');
  assert.equal(byName.traceNumber?.value, 'TRX123456');
  assert.equal(byName.bankName?.value, 'Mellat');
});

test('confidence gating: critical fields need the higher threshold', () => {
  const fields: ExtractedField[] = [
    { name: 'documentNumber', value: 'Z1', confidence: 0.6, source: 'VISUAL' },
    { name: 'fullName', value: 'A B', confidence: 0.6, source: 'VISUAL' },
    { name: 'surname', value: 'B', confidence: 0.4, source: 'VISUAL' },
  ];
  const accepted = acceptedFields(fields, ENV);
  assert.deepEqual(accepted.map((f) => f.name), ['fullName']);
  const t = ocrThresholds(ENV);
  assert.equal(t.min, 0.55);
  assert.equal(t.critical, 0.75);
});

test('comparisons: match / mismatch / low confidence / expired / missing', () => {
  const name = compareOne({ field: 'fullName', labelFa: 'نام', kind: 'name', formValue: 'Mohammad Ali Ahmadi', docValue: 'mohammad ali ahmadi', docConfidence: 0.99 }, ENV);
  assert.equal(name.result, 'MATCH');
  assert.equal(comparisonToBoolean(name), true);

  const num = compareOne({ field: 'documentNumber', labelFa: 'شماره مدرک', kind: 'number', formValue: 'Z12345679', docValue: 'Z12345678', docConfidence: 0.99 }, ENV);
  assert.equal(num.result, 'MISMATCH');
  assert.equal(comparisonToBoolean(num), false);

  const low = compareOne({ field: 'documentNumber', labelFa: 'شماره مدرک', kind: 'number', formValue: 'Z12345678', docValue: 'Z12345678', docConfidence: 0.6 }, ENV);
  assert.equal(low.result, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(comparisonToBoolean(low), null);

  const expired = compareOne({ field: 'expiryDate', labelFa: 'تاریخ انقضا', kind: 'expiry', docValue: '2020-01-01', docConfidence: 0.99 }, ENV, new Date('2026-01-01T00:00:00Z'));
  assert.equal(expired.result, 'EXPIRED');
  assert.equal(comparisonToBoolean(expired), false);

  const missing = compareOne({ field: 'fatherName', labelFa: 'نام پدر', kind: 'name', formValue: 'X' }, ENV);
  assert.equal(missing.result, 'MISSING');
  assert.equal(comparisonToBoolean(missing), null);
  assert.ok(missing.explanationFa.length > 0 && missing.recommendationFa.length > 0);

  const all = compareFields([{ field: 'fullName', labelFa: 'نام', kind: 'name', formValue: 'A B', docValue: 'a b', docConfidence: 0.9 }], ENV);
  assert.equal(all[0].result, 'MATCH');
});

test('receipt reconciliation never yields VERIFIED from OCR alone', () => {
  const base = { ocrStatus: 'EXTRACTED', dateMatch: true, amountMatch: true, traceMatch: true, bankMatch: true, duplicateTrace: false };
  assert.equal(reconcileReceipt(base).result, 'PENDING_BANK_CONFIRMATION');
  assert.equal(reconcileReceipt({ ...base, duplicateTrace: true }).result, 'DUPLICATE_REFERENCE');
  assert.equal(reconcileReceipt({ ...base, amountMatch: false }).result, 'AMOUNT_MISMATCH');
  assert.equal(reconcileReceipt({ ...base, traceMatch: false }).result, 'REFERENCE_NOT_FOUND');
  assert.equal(reconcileReceipt({ ...base, dateMatch: null }).result, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(reconcileReceipt({ ...base, ocrStatus: 'MANUAL_REQUIRED' }).result, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(reconcileReceipt({ ...base, currencyMatch: false }).result, 'CURRENCY_MISMATCH');
});

test('OCR endpoint policy: prod HTTP requires explicit opt-in, credentials rejected', () => {
  assert.equal(ocrEndpoint({ NODE_ENV: 'production', ACMS_OCR_URL: 'http://ocr:8808/v1/ocr' }), null);
  assert.ok(ocrEndpoint({ NODE_ENV: 'production', ACMS_OCR_URL: 'http://ocr:8808/v1/ocr', ACMS_OCR_ALLOW_HTTP: '1' }));
  assert.ok(ocrEndpoint({ NODE_ENV: 'production', ACMS_OCR_URL: 'https://ocr.internal/v1/ocr' }));
  assert.equal(ocrEndpoint({ ACMS_OCR_URL: 'https://user:pass@ocr.internal/v1/ocr' }), null);
  assert.equal(ocrEndpoint({}), null);
  assert.equal(ocrTimeoutMs({}), 60_000);
  assert.equal(ocrTimeoutMs({ ACMS_OCR_TIMEOUT_MS: '999999' }), 150_000);
  assert.equal(ocrTimeoutMs({ ACMS_OCR_TIMEOUT_MS: '10' }), 5_000);
  assert.equal(langHintFor('TAZKIRA'), 'arabic');
  assert.equal(langHintFor('PASSPORT'), 'en');
  assert.equal(langHintFor('PAYMENT_RECEIPT'), 'en');
});

test('unconfigured OCR fails closed to manual review (no fabricated fields)', async () => {
  const out = await processDocumentBytes(Buffer.from('x'), 'image/png', 'PASSPORT', {});
  assert.equal(out.status, 'MANUAL_REQUIRED');
  assert.deepEqual(out.flat, {});
  assert.equal(out.manualReview, true);
});

test('citizen summary never exposes raw extracted field values', () => {
  const stored = JSON.stringify({
    _v: 2, readability: 'GOOD', engine: 'paddleocr',
    fields: [{ name: 'documentNumber', value: 'Z12345678', confidence: 0.99, source: 'MRZ' }],
    comparisons: [{ field: 'documentNumber', labelFa: 'شماره مدرک', result: 'MATCH', formValue: 'Z12345678', docValue: 'Z12345678', explanationFa: 'x', recommendationFa: 'y' }],
  });
  const summary = citizenOcrSummary(stored);
  assert.equal(summary.readability, 'GOOD');
  assert.equal(summary.comparisons?.[0].result, 'MATCH');
  assert.equal((summary as any).fields, undefined);
});

test('sealed OCR payload round-trips only with the right context', () => {
  const prev = process.env.ID_ENC_KEY;
  process.env.ID_ENC_KEY = 'test-id-enc-key-0123456789abcdef0123456789';
  try {
    const sealed = sealOcrData({ fields: [{ name: 'fullName', value: 'A B' }] });
    assert.ok(sealed.startsWith('enc:v1:'));
    const opened = openOcrData(sealed);
    assert.equal((opened?.fields as any)?.[0]?.value, 'A B');
    assert.equal(openOcrData('not-sealed'), null);
    assert.equal(openOcrData(null), null);
  } finally {
    if (prev === undefined) delete process.env.ID_ENC_KEY; else process.env.ID_ENC_KEY = prev;
  }
});
