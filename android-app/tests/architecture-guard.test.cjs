/** Static guards for the centralized-API rule. */
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path');
const root = path.join(__dirname, '..');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const rel = (f) => path.relative(root, f).split(path.sep).join('/');
const code = (dir) => walk(path.join(root, dir)).filter((f) => /\.(tsx?|mjs)$/.test(f) && !f.endsWith('.d.ts'));
test('screens never call fetch/axios or construct API URLs', () => {
  for (const f of code('app')) { const s = fs.readFileSync(f, 'utf8'); assert.doesNotMatch(s, /\bfetch\s*\(|axios|XMLHttpRequest/, `${rel(f)} calls the network directly`); assert.doesNotMatch(s, /https?:\/\/(?!www\.w3\.org)/, `${rel(f)} hardcodes a URL`); }
});
test('only the API layer, auth and upload code may use fetch', () => {
  const allowed = new Set(['src/lib/api/client.ts', 'src/lib/api/documents.ts', 'src/lib/auth/mobileAuth.ts']);
  for (const f of code('src')) { const s = fs.readFileSync(f, 'utf8'); if (/\bfetch\s*\(/.test(s)) assert.ok(allowed.has(rel(f)), `${rel(f)} uses fetch outside the API layer`); }
});
test('no hardcoded http(s) origins or localhost anywhere in app/src', () => {
  for (const f of [...code('app'), ...code('src')]) {
    if (['src/lib/api/origin.ts', 'src/lib/api/paymentContract.mjs'].includes(rel(f))) continue; // origin.ts: __DEV__-only http allowance; paymentContract.mjs: deny-list that REJECTS local gateway URLs
    const s = fs.readFileSync(f, 'utf8').replace(/https:\/\/acms\.invalid/g, '');
    assert.doesNotMatch(s, /localhost|127\.0\.0\.1|10\.0\.2\.2/, `${rel(f)} references a local host`);
  }
});
test('api base URL is read in exactly one module', () => {
  const hits = [...code('app'), ...code('src')].filter((f) => /EXPO_PUBLIC_ACMS_API_URL/.test(fs.readFileSync(f, 'utf8'))).map(rel);
  assert.deepEqual(hits, ['src/lib/api/origin.ts']);
});
test('client normalizes errors, never logs tokens/headers, and logs only in __DEV__', () => {
  const s = fs.readFileSync(path.join(root, 'src/lib/api/client.ts'), 'utf8');
  assert.match(s, /normalizeApiError/); assert.match(s, /__DEV__/);
  assert.doesNotMatch(s, /console\.(log|debug|info|warn|error)\([^)]*(token|headers|Authorization|body)/i);
});
test('cache is cleared when a session ends', () => {
  assert.match(fs.readFileSync(path.join(root, 'src/lib/auth/mobileAuth.ts'), 'utf8'), /queryCache\.clear\(\)/);
  assert.match(fs.readFileSync(path.join(root, 'src/lib/api/client.ts'), 'utf8'), /queryCache\.clear\(\)/);
});
test('five primary tabs; no dead routes', () => {
  const layout = fs.readFileSync(path.join(root, 'app/(tabs)/_layout.tsx'), 'utf8');
  const names = [...layout.matchAll(/Tabs\.Screen name="([\w-]+)"/g)].map((m) => m[1]);
  for (const n of names) assert.ok(fs.existsSync(path.join(root, 'app/(tabs)', `${n}.tsx`)), `tab ${n} has no screen`);
  for (const f of fs.readdirSync(path.join(root, 'app/(tabs)'))) if (f !== '_layout.tsx') assert.ok(names.includes(f.replace('.tsx', '')), `screen ${f} is not registered`);
  assert.equal([...layout.matchAll(/Tabs\.Screen name="\w+" options=\{\{ title/g)].length, 5);
});
test('every Persian tab/dashboard key exists in all three languages', async () => {
  const src = fs.readFileSync(path.join(root, 'src/lib/i18n/translations.ts'), 'utf8');
  const keysIn = (from, to) => new Set([...src.slice(from, to).matchAll(/(\w+):'/g)].map((m) => m[1]));
  const iD = src.indexOf('const dari'), iP = src.indexOf('pashto:'), iE = src.indexOf('en: {');
  const d = keysIn(iD, iP), p = keysIn(iP, iE), e = keysIn(iE, src.length);
  for (const k of d) { assert.ok(p.has(k), `pashto missing ${k}`); assert.ok(e.has(k), `en missing ${k}`); }
});
