const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const appRoot = path.resolve(__dirname, '..');
const workspaceRoot = path.resolve(appRoot, '..');
const readApp = (p) => fs.readFileSync(path.join(appRoot, p), 'utf8');
const readServer = (p) => fs.readFileSync(path.join(workspaceRoot, p), 'utf8');

test('mobile security API client exposes profile, devices and session revocation', () => {
  const src = readApp('src/lib/api/mobileSecurity.ts');
  for (const fn of ['getMobileMe', 'listMobileDevices', 'revokeMobileDevice', 'logoutAllMobileSessions']) assert.match(src, new RegExp(`export\\s+(async\\s+)?function\\s+${fn}|export\\s+const\\s+${fn}`), fn);
  assert.match(src, /\/api\/mobile\/auth\/me/);
  assert.match(src, /\/api\/mobile\/devices/);
  assert.match(src, /\/api\/mobile\/auth\/logout-all/);
  assert.match(src, /clearTokens\(\)/);
});

test('Android registration starts the canonical identity and liveness flow', () => {
  const login = readApp('app/login.tsx');
  const origin = readApp('src/lib/api/origin.ts');
  const signup = readServer('app/signup/page.tsx');
  const register = readServer('app/api/auth/register/route.ts');
  assert.match(login, /Linking\.openURL\(signupUrl\(\)\)/);
  assert.match(origin, /\/signup/);
  assert.match(signup, /fetch\('\/api\/auth\/register'/);
  assert.match(register, /ch\.purpose!=='REGISTER'/);
  assert.match(register, /ch\.stage!==STAGES\.length/);
});

test('server mobile security routes are present and require mobile citizen session', () => {
  for (const file of ['app/api/mobile/auth/me/route.ts', 'app/api/mobile/auth/logout-all/route.ts', 'app/api/mobile/devices/route.ts']) {
    const src = readServer(file);
    assert.match(src, /getSession\(\)/, file);
    assert.match(src, /channel\s*!==\s*'mobile'/, file);
    assert.match(src, /role\s*!==\s*'CITIZEN'/, file);
  }
});

test('device revocation updates device and revokes device sessions', () => {
  const src = readServer('app/api/mobile/devices/route.ts');
  assert.match(src, /mobileDevice\.updateMany/);
  assert.match(src, /mobileSession\.updateMany/);
  assert.match(src, /DEVICE_REVOKED/);
});
