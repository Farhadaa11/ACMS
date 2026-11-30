import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateAppointmentSlot, canTransitionTransfer, assertTransferTransition, makeConsulateTransferIdempotencyKey } from '../lib/special-identity-operations';

const start = new Date('2027-01-10T10:00:00Z');
const slot = { startsAt: start, endsAt: new Date('2027-01-10T10:30:00Z'), capacity: 4, booked: 3 };

test('slot validation allows a valid appointment within slot capacity', () => {
  assert.deepEqual(validateAppointmentSlot(slot, new Date('2027-01-10T10:15:00Z'), new Date('2027-01-01T00:00:00Z')), { valid: true, errors: [] });
});
test('slot validation rejects full, disabled, past, or out-of-window appointments', () => {
  assert.ok(validateAppointmentSlot({ ...slot, booked: 4 }, new Date('2027-01-10T10:15:00Z'), new Date('2027-01-01')).errors.includes('SLOT_FULL'));
  assert.ok(validateAppointmentSlot({ ...slot, enabled: false }, new Date('2027-01-10T10:15:00Z'), new Date('2027-01-01')).errors.includes('SLOT_DISABLED'));
  assert.ok(validateAppointmentSlot(slot, new Date('2026-12-31T10:15:00Z'), new Date('2027-01-01')).errors.includes('APPOINTMENT_IN_PAST'));
  assert.ok(validateAppointmentSlot(slot, new Date('2027-01-10T10:30:00Z'), new Date('2027-01-01')).errors.includes('OUTSIDE_SLOT'));
});
test('consulate transfer workflow requires sending and acknowledgement; retries cannot acknowledge directly', () => {
  assert.equal(canTransitionTransfer('QUEUED', 'SENDING'), true);
  assert.equal(canTransitionTransfer('SENDING', 'ACKNOWLEDGED'), true);
  assert.equal(canTransitionTransfer('RETRY', 'ACKNOWLEDGED'), false);
  assert.throws(() => assertTransferTransition('RETRY', 'ACKNOWLEDGED'));
});
test('transfer idempotency key is stable by case and packet version', () => {
  assert.equal(makeConsulateTransferIdempotencyKey('CASE-100', 2), 'ACMS-MSH-CASE-100-V2');
  assert.throws(() => makeConsulateTransferIdempotencyKey('', 1));
  assert.throws(() => makeConsulateTransferIdempotencyKey('CASE-100', 0));
});
