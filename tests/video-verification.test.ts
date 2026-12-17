import { test } from 'node:test';
import assert from 'node:assert';
import { validateDuration, durationInRange, requiresManualReview, canGenerateInvoice, VIDEO_MIN_SEC, VIDEO_MAX_SEC } from '../lib/identity/video-verification';

test('mandatory window is 20-25 seconds', () => {
  assert.equal(VIDEO_MIN_SEC, 20);
  assert.equal(VIDEO_MAX_SEC, 25);
});

test('durations below 20s are rejected (with ±0.5s measurement tolerance)', () => {
  assert.equal(validateDuration(10).ok, false);
  assert.equal(validateDuration(17).ok, false);
  assert.equal(validateDuration(19).ok, false);
  assert.equal(validateDuration(19.4).ok, false);
  assert.equal(durationInRange(19.4), false);
  assert.equal(durationInRange(19.5), true);
});

test('exactly 20s and exactly 25s are accepted', () => {
  assert.equal(validateDuration(20).ok, true);
  assert.equal(validateDuration(25).ok, true);
  assert.equal(durationInRange(20), true);
  assert.equal(durationInRange(25), true);
  assert.equal(durationInRange(22.5), true);
});

test('durations above 25s are rejected (with ±0.5s measurement tolerance)', () => {
  assert.equal(durationInRange(25.5), true);
  assert.equal(durationInRange(25.6), false);
  assert.equal(validateDuration(26).ok, false);
  assert.equal(validateDuration(60).ok, false);
});

test('non-finite durations are rejected', () => {
  assert.equal(durationInRange(Number.NaN), false);
  assert.equal(durationInRange(Number.POSITIVE_INFINITY), false);
  assert.equal(validateDuration(Number.NaN).ok, false);
});

test('manual review fallback: anything but match/pass/ok requires review', () => {
  const base = { videoId: 'v', faceMatch: 'MATCH', liveness: 'PASS', speechContent: 'OK', reviewRequired: false } as any;
  assert.equal(requiresManualReview(base), false);
  assert.equal(requiresManualReview({ ...base, faceMatch: 'UNCERTAIN' }), true);
  assert.equal(requiresManualReview({ ...base, liveness: 'UNKNOWN' }), true);
  assert.equal(requiresManualReview({ ...base, speechContent: 'UNKNOWN' }), true);
});

test('invoice gate', () => {
  const r = { videoId: 'v', faceMatch: 'MATCH', liveness: 'PASS', speechContent: 'OK', reviewRequired: false } as any;
  assert.equal(canGenerateInvoice(r), true);
  assert.equal(canGenerateInvoice(undefined), false);
  assert.equal(canGenerateInvoice({ ...r, reviewRequired: true }), false);
});
