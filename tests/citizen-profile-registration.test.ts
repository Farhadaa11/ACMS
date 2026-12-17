import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateProfile, normalizeDateOfBirth } from '../lib/validation/profile';
import { extractFields, classifyDocument, jalaliToGregorian } from '../lib/identity/ocr-extract';
import { langHintFor } from '../lib/identity/ocr-client';
import { buildIdentityComparisons, registrationCheckStatus } from '../lib/identity/ocr-persist';

const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const line = (text: string, confidence = 0.95) => ({ text, confidence });
const now = new Date('2026-12-14T00:00:00Z');

const base = {
  fullName: 'محمد علی احمدی', fatherName: 'احمد', phone: '+93700000000',
  dateOfBirth: '1990-03-15', gender: 'MALE', nationality: 'AF',
  residenceCountry: 'Afghanistan', residenceCity: 'Kabul',
  address: 'Street 1, House 2, Kabul', postalCode: '1001',
  identityDocumentType: 'AMAYESH', identityDocumentNumber: '123456789',
} as any;

test('profile: Amayesh is an accepted identity type for Afghan citizens', () => {
  const r = validateProfile(base, now);
  assert.ok(r.ok, JSON.stringify(!r.ok && r.errors));
});

test('profile: Jalali DOB slash forms normalize to Gregorian ISO', () => {
  assert.equal(normalizeDateOfBirth('1400/01/01'), '2021-03-21');
  assert.equal(normalizeDateOfBirth('1370/12/24'), jalaliToGregorian('1370/12/24'));
  assert.equal(normalizeDateOfBirth('24/12/1370'), jalaliToGregorian('1370/12/24'));
  const r = validateProfile({ ...base, dateOfBirth: '1370/12/24' }, now);
  assert.ok(r.ok);
  assert.equal(r.ok && r.data.dateOfBirth, jalaliToGregorian('1370/12/24'));
});

test('profile: Gregorian dash DOB stays Gregorian; impossible Jalali month rejected', () => {
  const r = validateProfile({ ...base, dateOfBirth: '1990-03-15' }, now);
  assert.ok(r.ok && r.data.dateOfBirth === '1990-03-15');
  assert.equal(validateProfile({ ...base, dateOfBirth: '1400/13/01' }, now).ok, false);
  assert.equal(validateProfile({ ...base, dateOfBirth: '1400/12/30' }, now).ok, false);
});

test('profile: extended personal/address/delivery fields validated when present', () => {
  const ok = validateProfile({
    ...base, grandfatherName: 'محمود', placeOfBirth: 'کابل', secondaryPhone: '+93711111111',
    addressProvince: 'کابل', addressDistrict: 'ناحیه ۵', addressNeighborhood: 'کارت پروان',
    addressStreet: 'خیابان جوی شیر', addressAlley: 'کوچه ۳', addressHouseNumber: '12',
    deliveryInstructions: 'لطفاً زنگ بزنید', deliveryAddress: 'تهران، خیابان ولیعصر، پلاک ۱۰',
    deliveryRecipientName: 'علی احمدی', deliveryRecipientPhone: '+989120000000',
  }, now);
  assert.ok(ok.ok, JSON.stringify(!ok.ok && ok.errors));
  assert.equal(validateProfile({ ...base, secondaryPhone: 'abc' }, now).ok, false);
  assert.equal(validateProfile({ ...base, deliveryRecipientPhone: '12' }, now).ok, false);
  assert.equal(validateProfile({ ...base, deliveryRecipientName: 'ab' }, now).ok, false);
});

test('profile: omitted extended fields keep profile valid (backward compatible)', () => {
  assert.ok(validateProfile(base, now).ok);
});

test('amayesh: classification, Arabic-script hint and label extraction', () => {
  assert.equal(langHintFor('AMAYESH'), 'arabic');
  assert.equal(langHintFor('ASYLUM_CARD'), 'arabic');
  const lines = [
    line('کارت آمایش'), line('نام'), line('محمد علی احمدی'), line('نام پدر'), line('احمد'),
    line('شماره کارت آمایش'), line('123456789'), line('تاریخ تولد'), line('1370/12/24'),
    line('تاریخ اعتبار'), line('1405/12/29'),
  ];
  assert.equal(classifyDocument(lines).category, 'AMAYESH');
  const out = extractFields(lines, 'AMAYESH');
  const byName = Object.fromEntries(out.fields.map((f) => [f.name, f]));
  assert.equal(byName.documentNumber?.value, '123456789');
  assert.equal(byName.fullName?.value, 'محمد علی احمدی');
  assert.equal(byName.fatherName?.value, 'احمد');
  assert.equal(byName.birthDate?.normalized, jalaliToGregorian('1370/12/24'));
  assert.equal(byName.expiryDate?.normalized, jalaliToGregorian('1405/12/29'));
});

test('registration check: status derivation never approves on uncertainty', () => {
  const cmp = (result: string) => ({ field: 'x', labelFa: 'x', result, formValue: null, docValue: null, explanationFa: '', recommendationFa: '' } as any);
  assert.equal(registrationCheckStatus([cmp('MATCH'), cmp('MATCH')]), 'MATCHED');
  assert.equal(registrationCheckStatus([cmp('MATCH'), cmp('MISMATCH')]), 'MISMATCH');
  assert.equal(registrationCheckStatus([cmp('MATCH'), cmp('EXPIRED')]), 'MISMATCH');
  assert.equal(registrationCheckStatus([cmp('MATCH'), cmp('LOW_CONFIDENCE')]), 'MANUAL_REVIEW_REQUIRED');
  assert.equal(registrationCheckStatus([cmp('MANUAL_REVIEW_REQUIRED')]), 'MANUAL_REVIEW_REQUIRED');
  assert.equal(registrationCheckStatus([]), 'MANUAL_REVIEW_REQUIRED');
});

test('registration check: grandfather compared only when profile provides it', () => {
  const fields = [{ name: 'grandfatherName', value: 'محمود', confidence: 0.95, source: 'LABEL' as const }];
  const withG = buildIdentityComparisons(fields, { grandfatherName: 'محمود' });
  assert.ok(withG.some((c) => c.field === 'grandfatherName' && c.result === 'MATCH'));
  const withoutG = buildIdentityComparisons(fields, {});
  assert.ok(!withoutG.some((c) => c.field === 'grandfatherName'));
});

test('wiring: citizen identity upload matches only at registration time (atomic claim + audit)', () => {
  const s = read('app/api/account/identity-docs/route.ts');
  assert.match(s, /registrationIdentityCheckAt:true/);
  assert.match(s, /performRegistrationCheck/);
  assert.match(s, /registrationIdentityCheckAt:null/);
  assert.match(s, /REGISTRATION_IDENTITY_OCR_CHECK/);
  assert.match(s, /skipped-existing-profile/);
});

test('wiring: family documents match only on the first document', () => {
  const s = read('app/api/account/family/[id]/documents/route.ts');
  assert.match(s, /priorDocCount===0/);
  assert.match(s, /REGISTRATION_IDENTITY_OCR_CHECK/);
  assert.match(s, /skipped-existing-profile/);
});

test('wiring: account PATCH preserves extended fields for clients that omit them', () => {
  const s = read('app/api/account/route.ts');
  assert.match(s, /EXTENDED_PROFILE_FIELDS/);
  assert.match(s, /hasOwnProperty\.call\(b,k\)/);
  const reg = read('app/api/auth/register/route.ts');
  assert.match(reg, /\.\.\.extProfile/);
});

test('schema: additive profile fields present in all Prisma schemas + migration', () => {
  for (const f of ['prisma/schema.postgres.prisma', 'prisma/schema.prisma', 'prisma/schema.sqlite-source.prisma']) {
    const s = read(f);
    assert.match(s, /grandfatherName String\?/);
    assert.match(s, /registrationIdentityCheckAt DateTime\?/);
    assert.match(s, /deliveryRecipientPhone String\?/);
  }
  const m = read('prisma/migrations/20261214143000_citizen_profile_registration_check/migration.sql');
  assert.match(m, /ADD COLUMN IF NOT EXISTS "registrationIdentityCheckStatus" TEXT/);
  assert.match(m, /ADD COLUMN IF NOT EXISTS "addressProvince" TEXT/);
});
