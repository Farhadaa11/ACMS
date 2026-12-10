import { test } from 'node:test';
import assert from 'node:assert';
import { runOcrWithRetry, validateOcrResult } from '../lib/identity/ocr-foundation';

test('ocr foundation retry and validation', async () => {
  let calls = 0;
  const provider = { name: 'mock', version: '1.0', extract: async () => { calls++; if (calls === 1) throw new Error('boom'); return { documentId: 'd1', engine: 'mock', engineVersion: '1.0', status: 'EXTRACTED', originalText: 'text', fields: [{ name: 'fullName', value: 'X', confidence: 0.9 }], pages: 1, processedAt: new Date().toISOString(), retries: 0 }; } };
  const r = await runOcrWithRetry(provider, Buffer.from('x'), 'image/png', 'PASSPORT', 2);
  assert.equal(r.status, 'EXTRACTED');
  assert.equal(validateOcrResult(r).ok, true);
});
