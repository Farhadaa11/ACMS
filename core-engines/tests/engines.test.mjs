import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/index.mjs';

test('Jalali<->Gregorian known anchors (Nowruz)', () => {
  assert.deepEqual(E.jalaliToGregorian(1400, 1, 1), [2021, 3, 21]);
  assert.deepEqual(E.jalaliToGregorian(1403, 1, 1), [2024, 3, 20]);
  assert.deepEqual(E.gregorianToJalali(2024, 3, 20), [1403, 1, 1]);
});
test('Jalali round-trip over 1300..1450 for every valid day', () => {
  for (let y = 1300; y <= 1450; y++) for (let m = 1; m <= 12; m++) for (let d = 1; d <= (m <= 6 ? 31 : m < 12 ? 30 : 29); d++) {
    const g = E.jalaliToGregorian(y, m, d); assert.deepEqual(E.gregorianToJalali(...g), [y, m, d]);
  }
});
test('31 Esfand only valid in a leap year; 31 Mehr never', () => {
  assert.equal(E.parseDateParts({ year: 1403, month: 12, day: 30, calendar: 'JALALI' }).ok, true); // 1403 is leap
  assert.equal(E.parseDateParts({ year: 1404, month: 12, day: 30, calendar: 'JALALI' }).ok, false);
  assert.equal(E.parseDateParts({ year: 1400, month: 7, day: 31, calendar: 'JALALI' }).ok, false);
});
test('Gregorian validity and mandatory calendar', () => {
  assert.equal(E.parseDateParts({ year: 2023, month: 2, day: 29, calendar: 'GREGORIAN' }).ok, false);
  assert.equal(E.parseDateParts({ year: 2024, month: 2, day: 29, calendar: 'GREGORIAN' }).iso, '2024-02-29');
  assert.equal(E.parseDateParts({ year: 2024, month: 2, day: 2 }).code, 'CALENDAR_REQUIRED');
});
test('ambiguous day/month is rejected, resolvable ones are not', () => {
  assert.equal(E.parseDateText('03/04/2000', { calendar: 'GREGORIAN' }).code, 'DATE_AMBIGUOUS_ORDER');
  assert.equal(E.parseDateText('25/04/2000', { calendar: 'GREGORIAN' }).iso, '2000-04-25');
  assert.equal(E.parseDateText('03/03/2000', { calendar: 'GREGORIAN' }).iso, '2000-03-03');
  assert.equal(E.parseDateText('03/04/2000', { calendar: 'GREGORIAN', order: 'DMY' }).iso, '2000-04-03');
  assert.equal(E.parseDateText('۱۳۷۹-۰۱-۱۵', { calendar: 'JALALI' }).ok, true); // Persian digits
});
test('age, birth and issue/expiry rules', () => {
  assert.equal(E.ageOn('2000-06-15', '2024-06-14'), 23);
  assert.equal(E.ageOn('2000-06-15', '2024-06-15'), 24);
  assert.equal(E.ageOn('2000-02-30', '2024-01-01'), null);
  assert.equal(E.validateBirthDate('2030-01-01', '2026-11-29').code, 'BIRTH_IN_FUTURE');
  assert.equal(E.validateBirthDate('1800-01-01', '2026-11-29').code, 'BIRTH_UNREALISTIC');
  assert.equal(E.validateIssueExpiry('2020-01-01', '2019-01-01', '2026-11-29').code, 'EXPIRY_BEFORE_ISSUE');
  assert.equal(E.validateIssueExpiry('2020-01-01', '2025-01-01', '2026-11-29').expired, true);
});
test('names: spec example is POSSIBLE_MATCH, not mismatch and not match', () => {
  assert.equal(E.compareNames('عبدالرحمن', 'عبدالرحمان').result, 'POSSIBLE_MATCH');
});
test('names: Arabic/Persian letter variants and spacing normalize; originals untouched', () => {
  assert.equal(E.compareNames('علي', 'علی').result, 'MATCH_AFTER_NORMALIZATION'); // Arabic yeh vs Persian yeh
  assert.equal(E.compareNames('عبد الرحمن', 'عبدالرحمن').result, 'MATCH_AFTER_NORMALIZATION');
  assert.equal(E.compareNames('Ahmad', 'Ahmad').result, 'EXACT_MATCH');
  assert.equal(E.compareNames('Ahmad', 'Zahir').result, 'MISMATCH');
  assert.equal(E.compareNames('', 'x').result, 'INSUFFICIENT_DATA');
  const raw = 'علي  '; E.normalizeName(raw); assert.equal(raw, 'علي  ');
});
test('name warnings: mixed script, whitespace, invisible chars', () => {
  assert.ok(E.nameWarnings('احمدA').includes('MIXED_SCRIPT_POSSIBLE_HOMOGLYPH'));
  assert.ok(E.nameWarnings(' احمد ').includes('EXTRA_WHITESPACE'));
  assert.ok(E.nameWarnings('احمد\u200Bخان').includes('INVISIBLE_CHARACTERS'));
});
const doc = { firstName: 'احمد', lastName: 'رحیمی', fatherName: 'عبدالرحمن', birthDate: '2000-01-01', documentNumber: 'P1234567', gender: 'M' };
test('identity: clean match is eligible, never more than eligible', () => {
  const r = E.matchIdentity({ ...doc }, doc); assert.equal(r.overall, 'EXACT_MATCH'); assert.equal(r.autoPassEligible, true); assert.equal(r.discrepancies.length, 0);
});
test('identity: spelling variance => POSSIBLE_MATCH + human review; date diff => MISMATCH', () => {
  const r = E.matchIdentity({ ...doc, fatherName: 'عبدالرحمان' }, doc);
  assert.equal(r.overall, 'POSSIBLE_MATCH'); assert.equal(r.autoPassEligible, false); assert.equal(r.discrepancies[0].needsHumanReview, true);
  const m = E.matchIdentity({ ...doc, birthDate: '2000-02-01' }, doc); assert.equal(m.overall, 'MISMATCH');
});
test('identity: low OCR confidence blocks auto pass', () => {
  const r = E.matchIdentity({ ...doc }, doc, { ocrConfidence: { lastName: 0.4 } });
  assert.equal(r.autoPassEligible, false); assert.equal(r.discrepancies.length, 1);
});
const now = '2026-11-29';
const rule = (o) => ({ id: 'R', version: 1, serviceId: 'PASSPORT_NEW', status: 'ACTIVE', approvedBy: 'mgr1', severity: 'ERROR', category: 'FIELD', errorCode: 'E', userMessage: 'u', staffMessage: 's', require: { op: 'required', field: 'x' }, ...o });
test('rules: unapproved / unverified / draft / expired rules never execute', () => {
  const res = E.evaluateRules([rule({ id: 'A', status: 'UNVERIFIED_NEEDS_APPROVAL' }), rule({ id: 'B', approvedBy: null }), rule({ id: 'C', status: 'DRAFT' }), rule({ id: 'D', expiresAt: '2026-01-01' }), rule({ id: 'F', effectiveFrom: '2027-01-01' })], {}, { now });
  assert.equal(res.outcome, 'AUTO_PASS'); assert.equal(res.executed.length, 0); assert.equal(res.skipped.length, 5);
});
test('rules: severity -> outcome mapping', () => {
  assert.equal(E.evaluateRules([rule({})], {}, { now }).outcome, 'INCOMPLETE');
  assert.equal(E.evaluateRules([rule({ severity: 'WARNING' })], {}, { now }).outcome, 'NEEDS_REVIEW');
  assert.equal(E.evaluateRules([rule({ severity: 'INFO' })], {}, { now }).outcome, 'AUTO_PASS');
  assert.equal(E.evaluateRules([rule({ severity: 'CRITICAL' })], {}, { now }).outcome, 'BLOCKED');
  assert.equal(E.evaluateRules([rule({ category: 'ELIGIBILITY' })], {}, { now }).outcome, 'BLOCKED');
  assert.equal(E.evaluateRules([rule({})], { x: 'ok' }, { now }).outcome, 'AUTO_PASS');
});
test('rules: conditional document rule and per-service scoping', () => {
  const lost = rule({ id: 'LOST', category: 'DOCUMENT', when: { op: 'equals', field: 'lost', value: true }, require: { op: 'documentPresent', docType: 'LOSS_REPORT' } });
  assert.equal(E.evaluateRules([lost], { lost: false, documents: [] }, { now }).outcome, 'AUTO_PASS');
  assert.equal(E.evaluateRules([lost], { lost: true, documents: [] }, { now }).outcome, 'INCOMPLETE');
  assert.equal(E.evaluateRules([lost], { lost: true, documents: [{ type: 'LOSS_REPORT', status: 'UPLOADED' }] }, { now }).outcome, 'AUTO_PASS');
  assert.equal(E.evaluateRules([lost], { lost: true, documents: [] }, { now, serviceId: 'OTHER' }).executed.length, 0);
});
test('rules: a broken rule yields SYSTEM_ERROR (fail closed), never AUTO_PASS', () => {
  const r = E.evaluateRules([rule({ require: { op: 'nope' } })], {}, { now });
  assert.equal(r.outcome, 'SYSTEM_ERROR');
});
const T = (o) => E.checkTransition({ workflow: E.DEFAULT_WORKFLOW, ...o });
test('workflow: cannot skip stages or jump straight to APPROVED', () => {
  assert.equal(T({ from: 'APPLICATION_DRAFT', to: 'APPROVED', actor: { userId: 'u', role: 'CONSULAR_MANAGER' } }).code, 'TRANSITION_NOT_ALLOWED');
});
test('workflow: roles are enforced', () => {
  assert.equal(T({ from: 'FINANCIAL_REVIEW', to: 'CONSULAR_REVIEW', actor: { userId: 'u', role: 'APPLICANT' }, ctx: { paymentRequired: true, paymentStatus: 'VERIFIED' } }).code, 'ROLE_NOT_ALLOWED');
});
test('workflow: payment gate, discrepancy gate, reason, separation of duties', () => {
  const fin = { userId: 'f', role: 'FINANCE_OFFICER' };
  assert.equal(T({ from: 'FINANCIAL_REVIEW', to: 'CONSULAR_REVIEW', actor: fin, ctx: { paymentRequired: true, paymentStatus: 'PENDING' } }).code, 'GATE_FAILED:PAYMENT_VERIFIED');
  assert.equal(T({ from: 'FINANCIAL_REVIEW', to: 'CONSULAR_REVIEW', actor: fin, ctx: { paymentRequired: true, paymentStatus: 'VERIFIED' } }).ok, true);
  const off = { userId: 'o', role: 'CONSULAR_OFFICER' };
  const ctx = { openDiscrepancies: 0, paymentRequired: true, paymentStatus: 'VERIFIED', submitterId: 'a' };
  assert.equal(T({ from: 'CONSULAR_REVIEW', to: 'APPROVED', actor: off, ctx: { ...ctx, openDiscrepancies: 1 }, reason: 'ok ok' }).code, 'GATE_FAILED:NO_OPEN_DISCREPANCIES');
  assert.equal(T({ from: 'CONSULAR_REVIEW', to: 'APPROVED', actor: off, ctx }).code, 'REASON_REQUIRED');
  assert.equal(T({ from: 'CONSULAR_REVIEW', to: 'APPROVED', actor: { userId: 'a', role: 'CONSULAR_OFFICER' }, ctx, reason: 'ok ok' }).code, 'SEPARATION_OF_DUTIES');
  assert.equal(T({ from: 'CONSULAR_REVIEW', to: 'APPROVED', actor: off, ctx, reason: 'verified' }).ok, true);
});
test('workflow: SYSTEM_ERROR / BLOCKED auto-review never advances', () => {
  const sys = { userId: 's', role: 'SYSTEM' };
  assert.equal(T({ from: 'AUTOMATIC_VALIDATION', to: 'DOCUMENT_REVIEW', actor: sys, ctx: { autoReviewOutcome: 'SYSTEM_ERROR' } }).code, 'GATE_FAILED:AUTO_REVIEW_COMPLETED');
  assert.equal(T({ from: 'APPLICATION_DRAFT', to: 'APPLICATION_SUBMITTED', actor: { userId: 'a', role: 'APPLICANT' }, ctx: { autoReviewOutcome: 'BLOCKED' } }).code, 'GATE_FAILED:VALIDATION_NOT_BLOCKED');
});
