#!/usr/bin/env node
// یک دستور: سامانهٔ وب + اپ اندروید با هم. بدون وابستگی خارجی.  استفاده: npm run dev
import { spawn, spawnSync } from 'node:child_process';

const env = (k, d) => process.env[k] ?? d;
const WEB_DIR = env('ACMS_WEB_DIR', 'web'), APP_DIR = env('ACMS_APP_DIR', 'android-app');
const WEB_PORT = env('ACMS_WEB_PORT', '3000');
const WEB_CMD = env('ACMS_WEB_CMD', 'npm run dev'), APP_CMD = env('ACMS_APP_CMD', 'npx expo start --android');
const HEALTH = env('ACMS_HEALTH_URL', `http://localhost:${WEB_PORT}/api/mobile/health`);
const READY_TIMEOUT_MS = Number(env('ACMS_READY_TIMEOUT_MS', '180000'));
const API_URL = `http://localhost:${WEB_PORT}`; // فقط localhost برای dev؛ اپ http را فقط برای localhost می‌پذیرد

const kids = []; let stopping = false;
const tag = (name, color) => (chunk) => { for (const l of String(chunk).split(/\r?\n/)) if (l) process.stdout.write(`\x1b[${color}m[${name}]\x1b[0m ${l}\n`); };
function run(name, color, cmd, cwd, extraEnv = {}) {
  const p = spawn(cmd, { cwd, shell: true, detached: process.platform !== 'win32', env: { ...process.env, ...extraEnv }, stdio: ['inherit', 'pipe', 'pipe'] });
  p.stdout.on('data', tag(name, color)); p.stderr.on('data', tag(name, color));
  p.on('exit', (code, sig) => { if (!stopping) { console.error(`[${name}] exited (${code ?? sig}); stopping everything.`); shutdown(code || 1); } });
  kids.push(p); return p;
}
// کل گروه پردازش (پوسته + فرزندان) بسته می‌شود تا وب/اپ یتیم نمانند
function shutdown(code = 0) {
  if (stopping) return; stopping = true;
  for (const p of kids) { try { process.platform === 'win32' ? spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F']) : process.kill(-p.pid, 'SIGTERM'); } catch {} }
  setTimeout(() => process.exit(code), 500);
}
process.on('SIGINT', () => shutdown(0)); process.on('SIGTERM', () => shutdown(0));

async function waitReady(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end && !stopping) {
    try { const r = await fetch(url); if (r.ok) return true; } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

console.log(`▶ web:  (${WEB_DIR}) ${WEB_CMD}  → ${API_URL}`);
run('web', 36, WEB_CMD, WEB_DIR, { PORT: WEB_PORT });
if (!(await waitReady(HEALTH, READY_TIMEOUT_MS))) { console.error(`✖ web did not become healthy at ${HEALTH}. App not started.`); shutdown(1); }
else {
  console.log('✔ web healthy');
  // گوشی/امولاتور: localhost را به کامپیوتر برمی‌گرداند (بدون شل‌کردن قانون HTTPS اپ)
  const adb = spawnSync('adb', ['reverse', `tcp:${WEB_PORT}`, `tcp:${WEB_PORT}`], { shell: true, encoding: 'utf8' });
  console.log(adb.status === 0 ? `✔ adb reverse tcp:${WEB_PORT}` : '⚠ adb reverse انجام نشد (دستگاه/adb در دسترس نیست). اگر از گوشی واقعی استفاده می‌کنید دستگاه را وصل و USB debugging را روشن کنید.');
  console.log(`▶ app:  (${APP_DIR}) ${APP_CMD}`);
  run('app', 35, APP_CMD, APP_DIR, { EXPO_PUBLIC_ACMS_API_URL: API_URL });
}
