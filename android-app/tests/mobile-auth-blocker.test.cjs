const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const auth = read('src/lib/auth/mobileAuth.ts');
const login = read('app/login.tsx');
const tokenStore = read('src/lib/auth/tokenStore.ts');

test('mobile auth follows the backend contract routes and stays fail-closed', () => {
  for (const route of ['/api/mobile/auth/login', '/api/mobile/auth/refresh', '/api/mobile/auth/logout']) assert.ok(auth.includes(route), route);
  assert.match(auth, /MOBILE_AUTH_API_NOT_IMPLEMENTED/);
  assert.match(auth, /validateAuthResult/);
  assert.match(auth, /credentials: 'omit'/);
  assert.doesNotMatch(auth, /Authorization/);
});

test('tokens are saved only after the server response validates', () => {
  assert.ok(auth.indexOf('parseResult(json)') < auth.indexOf('saveTokens(result.accessToken'));
});

test('logout reports whether server revocation succeeded and always cleans local tokens', () => {
  assert.match(auth, /serverRevoked/);
  assert.match(auth, /await clearTokens\(\);\s*return \{ serverRevoked \}/);
});

test('login screen calls mobileLogin and clears the password field afterwards', () => {
  assert.match(login, /mobileLogin\(username, password\)/);
  assert.match(login, /setPassword\(''\)/);
  assert.doesNotMatch(login, /forceRTL/);
});

test('tabs are guarded by a stored session and no preview bypass route exists', () => {
  assert.match(read('app/(tabs)/_layout.tsx'), /hasStoredSession/);
  assert.equal(fs.existsSync(path.join(root, 'app/preview.tsx')), false);
});

test('secure token storage validates token pair and clears on write failure', () => {
  assert.match(tokenStore, /validateTokenPair/);
  assert.match(tokenStore, /await clearTokens\(\)/);
  assert.match(tokenStore, /SECURE_TOKEN_DELETE_FAILED/);
});

test('API client retries once after refresh on 401 and has no import cycle with auth', () => {
  const client = read('src/lib/api/client.ts');
  assert.match(client, /refreshSession\(\)/);
  assert.match(client, /retried/);
  assert.doesNotMatch(read('src/lib/auth/mobileAuth.ts'), /api\/client/);
});
test('API client clears secure tokens instead of recursively calling dropSession', () => {
  const client = read('src/lib/api/client.ts');
  const match = client.match(/async function dropSession\(\): Promise<void> \{[\s\S]*?\n\}/);
  assert.ok(match, 'dropSession function must exist');
  assert.match(match[0], /await clearTokens\(\)/);
  assert.match(match[0], /queryCache\.clear\(\)/);
  assert.doesNotMatch(match[0], /await dropSession\(\)/, 'session cleanup must not recurse');
});
