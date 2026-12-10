import { test } from 'node:test';
import assert from 'node:assert';
import { preprocessImage, classifyDocument, validateFields, SCHEMAS } from '../lib/identity/document-processing';

test('doc processing quality and classification', () => {
  const r = preprocessImage(Buffer.from('x'.repeat(2000)));
  assert.ok(r.quality.score > 0.5);
  const c = classifyDocument('passport number 123');
  assert.equal(c.type, 'PASSPORT');
  const v = validateFields({ fullName: 'A', birthDate: '' });
  assert.equal(v.ok, false);
  assert.ok(SCHEMAS.PASSPORT.fields.includes('mrz'));
});
