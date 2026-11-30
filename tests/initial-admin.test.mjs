import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateAdminInput } from '../scripts/initial-admin-core.mjs';
const ok = { ADMIN_USERNAME: 'Ops.Lead', ADMIN_PASSWORD: 'Tr4veller-Blue-Kettle!', ADMIN_FULL_NAME: 'مدیر سامانه' };
test('accepts a strong password and normalizes the username', () => { assert.equal(validateAdminInput(ok).username, 'ops.lead'); });
test('rejects weak, short, guessable or username-containing passwords', () => {
  for (const pw of ['short1A!', 'alllowercaseletters', 'Demo@12345-extra', 'MyPassword-2026-xyz', 'ops.lead-Aa1!ops.lead']) assert.throws(() => validateAdminInput({ ...ok, ADMIN_PASSWORD: pw }), undefined, pw);
});
test('rejects guessable usernames and bad names', () => {
  for (const u of ['admin', 'root', 'a', 'has space', 'x'.repeat(80)]) assert.throws(() => validateAdminInput({ ...ok, ADMIN_USERNAME: u }), undefined, u);
  assert.throws(() => validateAdminInput({ ...ok, ADMIN_FULL_NAME: 'ab' }));
});
test('script is one-shot, never logs the password, and forces a password change', () => {
  const s = readFileSync('scripts/create-initial-admin.ts', 'utf8');
  assert.match(s, /SUPER_ADMIN already exists/); assert.match(s, /tempPasswordFields/);
  assert.doesNotMatch(s, /console\.\w+\([^)]*(\$\{password\}|\bpassword\b\s*[,)])/); // never prints the secret itself
});
