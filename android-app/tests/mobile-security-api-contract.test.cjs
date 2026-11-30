const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('mobile security API client exposes profile, devices and session revocation', () => {
  const src = read('src/lib/api/mobileSecurity.ts');
  for (const fn of ['getMobileMe', 'listMobileDevices', 'revokeMobileDevice', 'logoutAllMobileSessions']) assert.match(src, new RegExp(`export\\s+(async\\s+)?function\\s+${fn}|export\\s+const\\s+${fn}`), fn);
  assert.match(src, /\/api\/mobile\/auth\/me/);
  assert.match(src, /\/api\/mobile\/devices/);
  assert.match(src, /\/api\/mobile\/auth\/logout-all/);
  assert.match(src, /clearTokens\(\)/);
});

test('server mobile security routes are present and require mobile citizen session', () => {
  for (const file of ['app/api/mobile/auth/me/route.ts', 'app/api/mobile/auth/logout-all/route.ts', 'app/api/mobile/devices/route.ts']) {
    const src = read(file);
    assert.match(src, /getSession\(\)/, file);
    assert.match(src, /channel\s*!==\s*'mobile'/, file);
    assert.match(src, /role\s*!==\s*'CITIZEN'/, file);
  }
});

test('device revocation updates device and revokes device sessions', () => {
  const src = read('app/api/mobile/devices/route.ts');
  assert.match(src, /mobileDevice\.updateMany/);
  assert.match(src, /mobileSession\.updateMany/);
  assert.match(src, /DEVICE_REVOKED/);
});
