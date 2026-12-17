import { test } from 'node:test';
import assert from 'node:assert';
import { PaddleOcrAdapter, DocTrAdapter } from '../lib/identity/ocr-adapters';

test('paddle adapter is real: unconfigured OCR resolves to MANUAL_REVIEW without throwing', async () => {
  const prevUrl = process.env.ACMS_OCR_URL;
  process.env.ACMS_OCR_URL = '';
  try {
    const a = new PaddleOcrAdapter();
    assert.equal(a.name, 'paddleocr');
    assert.equal(a.version, '3.8.0');
    const result = await a.extract(Buffer.from('x'), 'image/png', 'PASSPORT');
    assert.equal(result.status, 'MANUAL_REVIEW');
    assert.deepEqual(result.fields, []);
    assert.equal(result.engine, 'paddleocr');
  } finally {
    if (prevUrl === undefined) delete process.env.ACMS_OCR_URL; else process.env.ACMS_OCR_URL = prevUrl;
  }
});

test('doctr adapter unavailable', async () => {
  const a = new DocTrAdapter();
  await assert.rejects(() => a.extract(Buffer.from('x'), 'image/png', 'PASSPORT'), /unavailable/);
});
