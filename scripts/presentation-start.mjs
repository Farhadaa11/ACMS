import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
if (!existsSync('.env')) {
  console.error('Missing .env. Run npm run presentation:setup first.');
  process.exit(1);
}
if (!existsSync('public/vendor/face-api/models')) {
  console.log('مدل‌های چهره پیدا نشد؛ در حال آماده‌سازی…');
  const fa = spawnSync(process.execPath, ['scripts/setup-face-assets.mjs', '--strict'], { stdio: 'inherit' });
  if (fa.status !== 0) { console.error('آماده‌سازی مدل‌های چهره ناموفق بود. «npm install» را کامل اجرا کنید.'); process.exit(1); }
}
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const result = spawnSync(npm, ['run', 'dev:sqlite'], { stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(result.status ?? 1);
