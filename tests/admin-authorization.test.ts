import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '..');

const PERM_GUARD = /requirePerm|actor\(|getSession|requireRole|hasPerm|requestScope|accessibleRequest/;

test('auth-config API route has admin guard', () => {
  const src = fs.readFileSync(path.join(root, 'app/api/admin/auth-config/route.ts'), 'utf8');
  assert.ok(PERM_GUARD.test(src), 'auth-config route missing permission guard');
});

test('health API route has admin guard', () => {
  const src = fs.readFileSync(path.join(root, 'app/api/admin/health/route.ts'), 'utf8');
  assert.ok(PERM_GUARD.test(src), 'health route missing permission guard');
});

test('dashboard page includes auth-config and health in can() map', () => {
  const src = fs.readFileSync(path.join(root, 'app/dashboard/page.tsx'), 'utf8');
  assert.ok(/'auth-config'/.test(src), 'dashboard missing auth-config permission entry');
  assert.ok(/'health'/.test(src), 'dashboard missing health permission entry');
  assert.ok(/setSection\('auth-config'\)/.test(src), 'dashboard missing auth-config nav button');
  assert.ok(/setSection\('health'\)/.test(src), 'dashboard missing health nav button');
});

test('dashboard renders AuthConfigPanel and HealthPanel components', () => {
  const src = fs.readFileSync(path.join(root, 'app/dashboard/page.tsx'), 'utf8');
  assert.ok(/function AuthConfigPanel/.test(src), 'missing AuthConfigPanel component');
  assert.ok(/function HealthPanel/.test(src), 'missing HealthPanel component');
  assert.ok(/section==='auth-config'/.test(src), 'missing auth-config section render');
  assert.ok(/section==='health'/.test(src), 'missing health section render');
});
