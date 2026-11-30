import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const envPath = '.env';
if (!existsSync(envPath)) {
  copyFileSync('.env.sqlite.example', envPath);
  console.log('Created .env for local SQLite presentation.');
}
let envText = readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '');
function setEnv(key, value) {
  const line = `${key}="${value}"`;
  const re = new RegExp(`^${key}=.*$`, 'm');
  envText = re.test(envText) ? envText.replace(re, line) : `${envText.trimEnd()}\n${line}\n`;
}
const valueOf = (key) => (envText.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1] || '').trim().replace(/^['"]|['"]$/g, '');
setEnv('ACMS_DB_PROVIDER', 'sqlite');
setEnv('DATABASE_URL', 'file:./dev.db');
setEnv('DEMO_MODE', 'true');
setEnv('NODE_ENV', 'development');
for (const key of ['ID_ENC_KEY', 'ID_HASH_KEY']) {
  if (valueOf(key) === 'GENERATE_ON_SETUP' || Buffer.byteLength(valueOf(key)) < 32) setEnv(key, randomBytes(48).toString('base64'));
}
writeFileSync(envPath, envText, 'utf8');
console.log('Local SQLite settings and demo mode are configured. PostgreSQL is not used.');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
// مدل‌های چهره باید روی خود دستگاه باشند (بدون اینترنت هم کار کنند)؛ نبودشان دقیقاً همان «گیر کردن در بارگذاری چهره» است.
const faceAssets = spawnSync(process.execPath, ['scripts/setup-face-assets.mjs', '--strict'], { stdio: 'inherit' });
if (faceAssets.status !== 0) {
  console.error('\nمدل‌های تشخیص چهره آماده نشد. ابتدا «npm install» را کامل (بدون --ignore-scripts) اجرا کنید و دوباره presentation:setup را بزنید.');
  process.exit(1);
}
const result = spawnSync(npm, ['run', 'setup:sqlite'], { stdio: 'inherit', shell: process.platform === 'win32' });
if (result.status !== 0) process.exit(result.status ?? 1);
console.log('\nSetup complete. Run: npm run presentation:start');
