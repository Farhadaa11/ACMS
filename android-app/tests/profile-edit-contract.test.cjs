const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const screen = fs.readFileSync(path.join(root, 'app/(tabs)/profile-edit.tsx'), 'utf8');
const api = fs.readFileSync(path.join(root, 'src/lib/api/account.ts'), 'utf8');
const home = fs.readFileSync(path.join(root, 'app/(tabs)/home.tsx'), 'utf8');

test('mobile profile editing uses the central API and submits the loaded profile version', () => {
  assert.match(screen, /updateMyProfile\(\{\s*\.\.\.form,\s*expectedUpdatedAt:\s*profileVersion\s*\}\)/);
  assert.match(api, /apiRequest<AccountSnapshot>\('\/api\/account'\)/);
  assert.match(api, /method:\s*'PATCH'/);
  assert.match(screen, /error\.status === 409/);
  assert.match(screen, /expectedUpdatedAt:\s*profileVersion/);
  assert.match(screen, /setEditVersion\(account\.data\.profileVersion/);
  assert.match(home, /route:\s*'\/\(tabs\)\/profile-edit'/);
});
