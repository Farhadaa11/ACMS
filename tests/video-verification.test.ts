import { test } from 'node:test';
import assert from 'node:assert';
import { validateDuration, requiresManualReview, canGenerateInvoice } from '../lib/identity/video-verification';

test('video duration validation', () => {
  assert.equal(validateDuration(10).ok, false);
  assert.equal(validateDuration(17).ok, true);
});

test('invoice gate', () => {
  const r = { videoId: 'v', faceMatch: 'MATCH', liveness: 'PASS', speechContent: 'OK', reviewRequired: false } as any;
  assert.equal(canGenerateInvoice(r), true);
  assert.equal(canGenerateInvoice(undefined), false);
});
