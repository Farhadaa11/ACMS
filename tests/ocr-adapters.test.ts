import { test } from 'node:test';
import assert from 'node:assert';
import { PaddleOcrAdapter, DocTrAdapter } from '../lib/identity/ocr-adapters';

test('paddle adapter unavailable', async () => {
  const a = new PaddleOcrAdapter();
  await assert.rejects(() => a.extract(Buffer.from('x'), 'image/png', 'PASSPORT'), /unavailable/);
});

test('doctr adapter unavailable', async () => {
  const a = new DocTrAdapter();
  await assert.rejects(() => a.extract(Buffer.from('x'), 'image/png', 'PASSPORT'), /unavailable/);
});
