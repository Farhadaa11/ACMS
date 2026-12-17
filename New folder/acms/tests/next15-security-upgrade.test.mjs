import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const pkg = JSON.parse(read('package.json'));

test('patched dependency targets are pinned and PostCSS override is global', () => {
  assert.equal(pkg.dependencies.next, '15.5.29');
  assert.equal(pkg.dependencies.sharp, '0.35.5');
  assert.equal(pkg.dependencies.zod, '4.6.7');
  assert.equal(pkg.devDependencies.postcss, '8.5.23');
  assert.equal(pkg.overrides?.postcss, '8.5.23');
  assert.equal(pkg.dependencies.react, '^18.3.1');
  assert.equal(pkg.dependencies['react-dom'], '^18.3.1');
  assert.equal(pkg.engines.node, '>=20.9.0');
});

test('Zod v4 record schemas declare both key and value schemas', () => {
  assert.match(read('app/api/requests/route.ts'), /z\.record\(z\.string\(\),\s*z\.string\(\)\)/);
  assert.match(read('app/api/admin/rubika/route.ts'), /z\.record\(z\.string\(\),\s*z\.string\(\)\.max\(1000\)\)/);
});

test('Next 15 async request APIs are awaited', () => {
  const auth = read('lib/auth.ts');
  const i18n = read('lib/i18n/server.ts');
  assert.match(auth, /await cookies\(\)/);
  assert.match(auth, /await headers\(\)/);
  assert.match(i18n, /await cookies\(\)/);
  assert.doesNotMatch(read('app/api/auth/logout/route.ts'), /(?<!await )cookies\(\)\./);
});

test('dynamic route and page params use Promise contexts', () => {
  const files = [
    'app/api/appointments/[id]/route.ts',
    'app/api/media/[id]/route.ts',
    'app/api/account/family/[id]/photo/route.ts',
    'app/api/account/family/[id]/documents/[docId]/route.ts',
    'app/api/admin/[res]/route.ts',
    'app/api/documents/[id]/route.ts',
    'app/history/[slug]/page.tsx',
    'app/dashboard/service/[code]/layout.tsx',
  ];
  for (const file of files) assert.match(read(file), /params:\s*Promise</, `${file} must use async params`);
  assert.match(read('app/history/page.tsx'), /searchParams:\s*Promise</);
});
