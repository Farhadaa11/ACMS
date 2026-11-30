import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const authSource = await readFile(new URL('../lib/auth.ts', import.meta.url), 'utf8');

test('mobile bearer bridge is explicit and requires mobile channel marker', () => {
  assert.match(authSource, /authorization\s*!==\s*null/);
  assert.match(authSource, /x-acms-channel.*mobile/);
  assert.match(authSource, /sessions\.authenticate\(match\[1\]\)/);
  assert.match(authSource, /u\.role !== 'CITIZEN'/);
});

test('invalid bearer does not fall back to browser cookie', () => {
  const bearerStart = authSource.indexOf('if (authorization !== null)');
  const cookieStart = authSource.indexOf('const cookieStore = await cookies();', bearerStart);
  assert.ok(bearerStart >= 0 && cookieStart > bearerStart);
  const bearerBranch = authSource.slice(bearerStart, cookieStart);
  assert.match(bearerBranch, /return null/);
  assert.doesNotMatch(bearerBranch, /cookieStore\.get/);
});

test('mobile channel is denied by staff actor guard', async () => {
  const guardSource = await readFile(new URL('../lib/guard.ts', import.meta.url), 'utf8');
  assert.match(guardSource, /s\.channel==='mobile'/);
});
