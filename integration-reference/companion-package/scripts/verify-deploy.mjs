#!/usr/bin/env node
// تأیید «سرور و اپ با هم اوکی‌اند».  استفاده: node scripts/verify-deploy.mjs https://acms.example.gov.af
const base = (process.argv[2] ?? process.env.ACMS_API_URL ?? '').replace(/\/$/, '');
if (!base) { console.error('usage: verify-deploy.mjs <https://api-origin>'); process.exit(2); }
const u = new URL(base); const local = ['localhost', '127.0.0.1'].includes(u.hostname);
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });
const T = () => AbortSignal.timeout(8000); // هیچ بررسی‌ای نباید بی‌نهایت منتظر بماند
const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: T() });

check('origin is HTTPS (اپ اجازهٔ http را فقط برای localhost می‌دهد)', u.protocol === 'https:' || local, u.protocol);
try {
  const h = await fetch(base + '/api/mobile/health', { signal: T() }); const j = await h.json().catch(() => null);
  check('GET /api/mobile/health → 200 {ok:true}', h.status === 200 && j?.ok === true, String(h.status));
  check('health: Cache-Control no-store', /no-store/i.test(h.headers.get('cache-control') ?? ''));
  if (u.protocol === 'https:') check('HSTS header', !!h.headers.get('strict-transport-security'));
  const l = await post('/api/mobile/auth/login', {});
  check('login route deployed (۴۰۰ برای بدنهٔ خالی، نه ۴۰۴/۵۰۰)', l.status === 400, String(l.status));
  check('login: no-store', /no-store/i.test(l.headers.get('cache-control') ?? ''));
  const r = await post('/api/mobile/auth/refresh', { refreshToken: 'x'.repeat(43) });
  check('refresh route deployed (۴۰۱ برای توکن ساختگی)', r.status === 401, String(r.status));
  const rj = await r.json().catch(() => ({}));
  check('refresh error generic (بدون افشای دلیل)', rj.code === 'INVALID_TOKEN' && !('stack' in rj), String(rj.code));
  const lo = await post('/api/mobile/auth/logout', { refreshToken: 'nope' });
  check('logout idempotent (۲۰۰)', lo.status === 200, String(lo.status));
  const me = await fetch(base + '/api/documents', { headers: { authorization: 'Bearer ' + 'x'.repeat(43) }, signal: T() });
  check('Bearer ساختگی به /api/documents ⇒ ۴۰۱ (نه ۲۰۰)', me.status === 401, String(me.status));
} catch (e) { check('server reachable', false, String(e.message ?? e)); }
for (const r of results) console.log(`${r.ok ? '✔' : '✖'} ${r.name}${r.detail ? '  [' + r.detail + ']' : ''}`);
const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `\nFAILED: ${failed} check(s)` : '\nALL OK'); process.exit(failed ? 1 : 0);
