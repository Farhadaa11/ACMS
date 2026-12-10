import { test } from 'node:test';
import assert from 'node:assert';
import { canGenerateInvoice } from '../lib/identity/workflow-gate';

test('invoice gate blocks', () => {
  const r = canGenerateInvoice({ identityApproved: true, videoApproved: true, paymentConfirmed: false, manualReviewPending: false, malwareScanPassed: true });
  assert.equal(r.allowed, false);
});

test('invoice gate allows', () => {
  const r = canGenerateInvoice({ identityApproved: true, videoApproved: true, paymentConfirmed: true, manualReviewPending: false, malwareScanPassed: true });
  assert.equal(r.allowed, true);
});
