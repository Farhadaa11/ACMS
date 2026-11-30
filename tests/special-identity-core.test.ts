import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTransitionSpecialIdentity, assertSpecialIdentityTransition, DEFAULT_SPECIAL_IDENTITY_DOCUMENTS, getSpecialIdentityDocumentReadiness, createAppointmentReference, makeAppointmentQrPayload, canSendMashhadPackage } from '../lib/special-identity-core';

test('special identity workflow allows intended review-to-appointment path and blocks bypass', () => {
  assert.equal(canTransitionSpecialIdentity('UNDER_DOCUMENT_REVIEW', 'DOCUMENTS_VERIFIED'), true);
  assert.equal(canTransitionSpecialIdentity('SUBMITTED', 'APPOINTMENT_BOOKED'), false);
  assert.throws(() => assertSpecialIdentityTransition('SUBMITTED', 'APPOINTMENT_BOOKED'));
});

test('required uploads are not appointment-ready until verified', () => {
  const uploaded = DEFAULT_SPECIAL_IDENTITY_DOCUMENTS.filter(d => d.required).map(d => ({ code: d.code, status: 'VERIFIED' as const, mimeType: d.code === 'APPLICANT_PHOTO' ? 'image/jpeg' : 'application/pdf', sizeBytes: 1024 }));
  assert.equal(getSpecialIdentityDocumentReadiness(DEFAULT_SPECIAL_IDENTITY_DOCUMENTS, uploaded).complete, true);
  assert.equal(getSpecialIdentityDocumentReadiness(DEFAULT_SPECIAL_IDENTITY_DOCUMENTS, uploaded.slice(0, 1)).complete, false);
});

test('appointment references are readable but QR payload carries opaque token only', () => {
  const ref = createAppointmentReference(new Date(2026, 10, 26), 'ab-123456');
  assert.match(ref, /^MSH-261126-123456$/);
  const payload = makeAppointmentQrPayload({ applicantName: 'Example Citizen', serviceName: 'Identity', consulateName: 'Mashhad', appointmentReference: ref, startsAt: new Date(), secureCaseToken: 'a-secure-opaque-token-with-length-24' });
  assert.equal(payload, 'ACMS-APPT:a-secure-opaque-token-with-length-24');
  assert.doesNotMatch(payload, /Example Citizen/);
});

test('package transmission is gated by verified documents, booking and Mashhad destination', () => {
  assert.equal(canSendMashhadPackage({ state: 'APPOINTMENT_BOOKED', consulateCode: 'AFG-MASHHAD', documentReady: true, appointmentReference: 'MSH-1' }), true);
  assert.equal(canSendMashhadPackage({ state: 'APPOINTMENT_BOOKED', consulateCode: 'OTHER', documentReady: true, appointmentReference: 'MSH-1' }), false);
  assert.equal(canSendMashhadPackage({ state: 'APPOINTMENT_BOOKED', consulateCode: 'AFG-MASHHAD', documentReady: false, appointmentReference: 'MSH-1' }), false);
});
