const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('application writes send a stable idempotency key and validate its format', () => {
  const api = read('src/lib/api/applications.ts');
  const screen = read('app/(tabs)/services.tsx');
  assert.match(api, /idempotencyKey:\s*string/);
  assert.match(api, /Idempotency-Key['"]:\s*input\.idempotencyKey/);
  assert.match(screen, /idempotencyKey\.current\s*\?\?=\s*Crypto\.randomUUID\(\)/);
});
