import test from 'node:test';
import assert from 'node:assert/strict';
import { approvedIdentityGate, hashVoiceChallenge } from '../lib/request-verification-core';

test('requires a staff-approved Afghan identity document', () => {
  assert.deepEqual(approvedIdentityGate('AF', []), { ok: false, missing: ['af-id'] });
  assert.deepEqual(approvedIdentityGate('AF', [{ documentType: 'PASSPORT', reviewStatus: 'PENDING', scan: 'CLEAN' }]), { ok: false, missing: ['af-id'] });
  assert.deepEqual(approvedIdentityGate('AF', [{ documentType: 'TAZKIRA', reviewStatus: 'APPROVED', scan: 'CLEAN' }]), { ok: true, missing: [] });
});

test('requires every document mandated by the nationality rules', () => {
  const passport = { documentType: 'PASSPORT', reviewStatus: 'APPROVED', scan: 'CLEAN' };
  assert.deepEqual(approvedIdentityGate('IR', [passport]), { ok: false, missing: ['ir-national'] });
  assert.deepEqual(approvedIdentityGate('IR', [passport, { documentType: 'IRAN_NATIONAL_ID', reviewStatus: 'APPROVED', scan: 'NOT_SCANNED' }]), { ok: true, missing: [] });
});

test('fails closed for unknown nationality and infected or failed identity files', () => {
  assert.deepEqual(approvedIdentityGate(null, [{ documentType: 'PASSPORT', reviewStatus: 'APPROVED', scan: 'CLEAN' }]), { ok: false, missing: ['NATIONALITY'] });
  assert.deepEqual(approvedIdentityGate('OTHER', [{ documentType: 'PASSPORT', reviewStatus: 'APPROVED', scan: 'INFECTED' }]), { ok: false, missing: ['other-passport'] });
  assert.deepEqual(approvedIdentityGate('OTHER', [{ documentType: 'PASSPORT', reviewStatus: 'APPROVED', scan: 'ERROR' }]), { ok: false, missing: ['other-passport'] });
});

test('voice challenge hash is normalized and bound to its one-time token', () => {
  const expected = hashVoiceChallenge('opaque-token', '۱۲۳ ۴۵۶');
  assert.equal(expected, hashVoiceChallenge('opaque-token', '123456'));
  assert.notEqual(expected, hashVoiceChallenge('different-token', '123456'));
});
