import test from 'node:test';
import assert from 'node:assert/strict';
import { optimizeMediaImage } from '../lib/media-image-core.ts';

const input = Buffer.from('untrusted-image');

test('media image optimizer returns only the decoded and re-encoded output', async () => {
  const output = Buffer.from('webp-output');
  const calls: string[] = [];
  const factory = (_bytes: Buffer, options: unknown) => {
    assert.deepEqual(options, { limitInputPixels: 50_000_000 });
    return {
      rotate() { calls.push('rotate'); return this; },
      resize(options: unknown) { calls.push('resize'); assert.deepEqual(options, { width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true }); return this; },
      webp(options: unknown) { calls.push('webp'); assert.deepEqual(options, { quality: 80 }); return this; },
      async toBuffer(options: unknown) { calls.push('buffer'); assert.deepEqual(options, { resolveWithObject: true }); return { data: output, info: { width: 800, height: 600 } }; },
    };
  };
  const result = await optimizeMediaImage(input, async () => factory);
  assert.deepEqual(result, { data: output, width: 800, height: 600 });
  assert.deepEqual(calls, ['rotate', 'resize', 'webp', 'buffer']);
});

test('media image optimizer fails closed when sharp is unavailable or decode fails', async () => {
  await assert.rejects(() => optimizeMediaImage(input, async () => { throw new Error('missing sharp'); }));
  const brokenFactory = () => ({ rotate() { return this; }, resize() { return this; }, webp() { return this; }, async toBuffer() { throw new Error('decode failed'); } });
  await assert.rejects(() => optimizeMediaImage(input, async () => brokenFactory));
});

test('media image optimizer rejects empty or malformed transform results', async () => {
  const brokenFactory = () => ({ rotate() { return this; }, resize() { return this; }, webp() { return this; }, async toBuffer() { return { data: Buffer.alloc(0), info: { width: 0, height: 0 } }; } });
  await assert.rejects(() => optimizeMediaImage(input, async () => brokenFactory));
});
