import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const verify = (url) => spawnSync(process.execPath, [path.join(here, 'verify-deploy.mjs'), url], { encoding: 'utf8' });
const listen = (handler) => new Promise((res) => { const s = http.createServer(handler); s.listen(0, '127.0.0.1', () => res(s)); });
const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };

test('verify-deploy: سرور درست ⇒ ALL OK', async () => {
  const s = await listen((q, r) => {
    if (q.url === '/api/mobile/health') return json(r, 200, { ok: true });
    if (q.url === '/api/mobile/auth/login') return json(r, 400, { code: 'BAD_REQUEST' });
    if (q.url === '/api/mobile/auth/refresh') return json(r, 401, { code: 'INVALID_TOKEN' });
    if (q.url === '/api/mobile/auth/logout') return json(r, 200, { ok: true });
    if (q.url === '/api/documents') return json(r, 401, { error: 'x' });
    json(r, 404, {});
  });
  const out = await new Promise((res) => { const p = spawn(process.execPath, [path.join(here, 'verify-deploy.mjs'), `http://127.0.0.1:${s.address().port}`]); let o = ''; p.stdout.on('data', (d) => o += d); p.on('exit', (c) => res({ c, o })); });
  s.close(); assert.equal(out.c, 0, out.o); assert.match(out.o, /ALL OK/);
});
test('verify-deploy: ماژول موبایل مستقر نشده (۴۰۴) ⇒ شکست', async () => {
  const s = await listen((q, r) => json(r, 404, {}));
  const out = await new Promise((res) => { const p = spawn(process.execPath, [path.join(here, 'verify-deploy.mjs'), `http://127.0.0.1:${s.address().port}`]); let o = ''; p.stdout.on('data', (d) => o += d); p.on('exit', (c) => res({ c, o })); });
  s.close(); assert.equal(out.c, 1); assert.match(out.o, /FAILED/);
});
test('verify-deploy: http غیر localhost ⇒ شکست؛ سرور در دسترس نیست ⇒ شکست', () => {
  const r = verify('http://example.invalid'); assert.equal(r.status, 1); assert.match(r.stdout, /✖ origin is HTTPS/);
  assert.equal(verify('http://127.0.0.1:1').status, 1);
});
const devEnv = (extra) => ({ ...process.env, ACMS_WEB_DIR: here, ACMS_APP_DIR: here, ACMS_WEB_PORT: '38211',
  ACMS_WEB_CMD: `"${process.execPath}" fixtures/fake-web.mjs`, ACMS_APP_CMD: `"${process.execPath}" fixtures/fake-app.mjs`, ...extra });
test('dev: وب بالا می‌آید ⇒ اپ با آدرس API درست شروع می‌شود؛ Ctrl+C هر دو را می‌بندد', async () => {
  const p = spawn(process.execPath, [path.join(here, 'dev.mjs')], { env: devEnv({}) });
  let out = ''; p.stdout.on('data', (d) => out += d); p.stderr.on('data', (d) => out += d);
  const t0 = Date.now(); while (!out.includes('APP_API_URL=') && Date.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 200));
  assert.match(out, /web healthy/); assert.match(out, /APP_API_URL=http:\/\/localhost:38211/);
  assert.ok(out.indexOf('web healthy') < out.indexOf('APP_API_URL='), 'اپ باید بعد از سالم‌شدن وب شروع شود');
  const exited = new Promise((r) => p.on('exit', r)); p.kill('SIGINT'); await exited;
  await new Promise((r) => setTimeout(r, 800));
  await assert.rejects(fetch('http://localhost:38211/api/mobile/health')); // وب هم بسته شد
});
test('dev: وب سالم نشد ⇒ اپ هرگز شروع نمی‌شود و کد خروج ≠ ۰', async () => {
  const p = spawn(process.execPath, [path.join(here, 'dev.mjs')], { env: devEnv({ ACMS_WEB_CMD: `"${process.execPath}" -e "setInterval(()=>{},1000)"`, ACMS_READY_TIMEOUT_MS: '2500' }) });
  let out = ''; p.stdout.on('data', (d) => out += d); p.stderr.on('data', (d) => out += d);
  const code = await new Promise((r) => p.on('exit', r));
  assert.notEqual(code, 0); assert.match(out, /did not become healthy/); assert.ok(!out.includes('APP_API_URL='));
});
