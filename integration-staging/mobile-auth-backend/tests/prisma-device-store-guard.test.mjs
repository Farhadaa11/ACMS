import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../lib/mobile/prisma-store.ts', import.meta.url), 'utf8');

test('mobile device upsert is scoped by both installation id and owner', () => {
  assert.match(source, /where:\s*\{\s*id:\s*d\.id,\s*userId:\s*d\.userId\s*\}/);
});

test('device collision cannot fall through to an owner-changing upsert', () => {
  assert.match(source, /tx\.mobileDevice\.create\(\{\s*data:\s*\{\s*\.\.\.d\s*\}\s*\}\)/);
  assert.doesNotMatch(source, /mobileDevice\.upsert\(\{\s*where:\s*\{\s*id:\s*d\.id\s*\}\s*,\s*create:/);
});
