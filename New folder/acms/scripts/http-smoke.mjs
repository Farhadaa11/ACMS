#!/usr/bin/env node
// ACMS — Stage 36: black-box HTTP smoke + security test against a RUNNING server (real HTTP, no mocks of the app).
//   node scripts/http-smoke.mjs http://127.0.0.1:3000            (یا BASE_URL=...)
//   node scripts/http-smoke.mjs http://127.0.0.1:3000 --rate     (+ بررسی Rate Limit؛ IP شما را حدود یک دقیقه محدود می‌کند)
// بدون کوکی/توکن اجرا می‌شود؛ هیچ داده‌ای نمی‌نویسد (درخواست‌های تغییردهنده با بدنهٔ خالی و بدون نشست رد می‌شوند).
// خروجی: جدول در ترمینال + smoke-report.json؛ کد خروج ۱ اگر هر FAIL وجود داشته باشد.
//   PASS = رفتار درست | WARN = نتیجهٔ نامشخص (مثلاً 404/400 پیش از بررسی دسترسی؛ بازبینی دستی) | FAIL = مشکل واقعی.
// محدودیت: این تست نشست معتبر ندارد؛ رفتار کاربر وارد‌شده (نقش‌ها، IDOR با دو حساب) را نمی‌سنجد — برای آن E2E با حساب‌های آزمایشی لازم است.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

// عمومی‌بودن عمدی (قبلاً در tests/api-route-guards.test.ts و بازبینی دستی مستند شده). هر چیز دیگر بدون نشست باید 401/403 بدهد.
export const PUBLIC_BY_DESIGN = new Set([
  'GET /api/health', 'GET /api/announcements', 'GET /api/rate', 'GET /api/theme', 'GET /api/tariffs', 'GET /api/seo/redirect',
  'GET /api/media/x', 'GET /api/track', 'GET /api/services', 'GET /api/pay', 'GET /api/pay/manual',
  'POST /api/complaints', 'POST /api/requests', 'GET /api/pay/callback', 'POST /api/pay/callback',
  'POST /api/auth/login', 'POST /api/auth/register', 'POST /api/auth/otp/verify', 'POST /api/auth/mfa/verify',
  'POST /api/auth/face/challenge', 'POST /api/auth/face/defer', 'POST /api/auth/face/step', 'POST /api/auth/face/verify',
  'POST /api/auth/logout',
]);

export function discoverRoutes(apiDir = path.resolve(HERE, '../app/api')) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'route.ts') {
        const src = fs.readFileSync(p, 'utf8');
        const url = '/api/' + path.relative(apiDir, path.dirname(p)).split(path.sep).filter(Boolean).map(s => (/^\[.+\]$/.test(s) ? 'x' : s)).join('/');
        for (const m of src.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b/g)) out.push({ method: m[1], url: url.replace(/\/$/, '') });
        for (const m of src.matchAll(/export\s+const\s+(GET|POST|PUT|PATCH|DELETE)\s*=/g)) out.push({ method: m[1], url: url.replace(/\/$/, '') });
      }
    }
  };
  walk(apiDir);
  return out.sort((a, b) => (a.url + a.method).localeCompare(b.url + b.method));
}

const STACK = /\n\s+at\s+\S+.*\(|node_modules[\\/]|\.(?:ts|tsx|js):\d+:\d+|PrismaClient|Invalid `prisma\./;
const hdr = (r, n) => r.headers.get(n);

export async function runSmoke({ base, routes = discoverRoutes(), rate = false, fetchImpl = fetch, log = () => {} }) {
  const results = [];
  const add = (level, name, detail = '') => { results.push({ level, name, detail }); log(level, name, detail); };
  const origin = new URL(base).origin;
  const call = async (method, url, { headers = {}, body, manual = true } = {}) => {
    const init = { method, headers: { origin, ...headers }, redirect: manual ? 'manual' : 'follow', signal: AbortSignal.timeout(15000) };
    if (body !== undefined && method !== 'GET') { init.body = body; init.headers['content-type'] = init.headers['content-type'] || 'application/json'; }
    const r = await fetchImpl(base.replace(/\/$/, '') + url, init);
    const text = await r.text().catch(() => '');
    return { r, text };
  };
  const leak = (name, text) => { if (STACK.test(text)) add('FAIL', `${name}: نشت Stack Trace/جزئیات داخلی در پاسخ`, text.slice(0, 160).replace(/\s+/g, ' ')); };

  // 1) Health
  try {
    const { r, text } = await call('GET', '/api/health');
    let j = null; try { j = JSON.parse(text); } catch { /* not json */ }
    if (![200, 503].includes(r.status) || !j || !['ok', 'degraded'].includes(j.status)) add('FAIL', 'GET /api/health', `status=${r.status}`);
    else add(r.status === 200 ? 'PASS' : 'FAIL', 'GET /api/health سلامت (دیتابیس + ذخیره‌سازی)', `status=${r.status} ${j.status}`);
    if (j && ('checks' in j || 'uptimeSeconds' in j)) add('FAIL', '/api/health بدون Bearer جزئیات داخلی افشا می‌کند');
    else if (j) add('PASS', '/api/health بدون Bearer فقط وضعیت کلی می‌دهد');
  } catch (e) { add('FAIL', 'GET /api/health', 'عدم اتصال: ' + (e?.message || e)); return finish(results); }

  // 2) هر مسیر غیرعمومی، بدون نشست → 401/403
  let probed = 0;
  for (const { method, url } of routes) {
    if (url === '/api/health') continue;
    const key = `${method} ${url}`;
    if (PUBLIC_BY_DESIGN.has(key) || url.startsWith('/api/cron/')) continue;
    try {
      const { r, text } = await call(method, url, { body: '{}' });
      probed++; leak(key, text);
      if (r.status === 401 || r.status === 403) { /* درست */ }
      else if (r.status >= 200 && r.status < 400) add('FAIL', `${key} بدون نشست پاسخ ${r.status} داد (باید 401/403)`);
      else if (r.status >= 500) add('FAIL', `${key} بدون نشست خطای سرور ${r.status} داد`);
      else add('WARN', `${key} → ${r.status} (پیش از بررسی دسترسی؛ بازبینی دستی)`);
    } catch (e) { add('FAIL', key, 'درخواست ناموفق: ' + (e?.message || e)); }
  }
  const warns = results.filter(x => x.level === 'WARN').length, fails = results.filter(x => x.level === 'FAIL').length;
  if (fails === 0) add('PASS', `${probed} مسیر/متد غیرعمومی بدون نشست رد شدند (۴۰۱/۴۰۳ یا نتیجهٔ نامشخص ${warns})`);

  // 3) Cron: بدون Bearer یا با Bearer غلط رد شود
  for (const { method, url } of routes.filter(x => x.url.startsWith('/api/cron/'))) {
    for (const [label, h] of [['بدون Bearer', {}], ['Bearer غلط', { authorization: 'Bearer wrong-' + Date.now() }]]) {
      const { r, text } = await call(method, url, { headers: h, body: '{}' });
      leak(`${method} ${url}`, text);
      add(r.status === 401 || r.status === 403 ? 'PASS' : 'FAIL', `${method} ${url} ${label}`, `status=${r.status}`);
    }
  }

  // 4) CSRF: مبدأ بیگانه روی مسیر تغییردهنده رد شود
  for (const [label, h] of [['Origin بیگانه', { origin: 'https://evil.example' }], ['Origin=null', { origin: 'null' }], ['Sec-Fetch-Site=cross-site', { 'sec-fetch-site': 'cross-site' }]]) {
    const { r } = await call('POST', '/api/auth/login', { headers: h, body: JSON.stringify({ username: 'x', password: 'x' }) });
    add(r.status === 403 ? 'PASS' : 'FAIL', `CSRF: POST /api/auth/login با ${label}`, `status=${r.status}`);
  }

  // 5) هدرهای امنیتی
  for (const u of ['/login', '/api/track?code=ZZZZZZ']) {
    const { r } = await call('GET', u);
    const miss = [];
    if (hdr(r, 'x-content-type-options') !== 'nosniff') miss.push('X-Content-Type-Options');
    if (!hdr(r, 'x-frame-options') && !/frame-ancestors/i.test(hdr(r, 'content-security-policy') || '')) miss.push('X-Frame-Options/frame-ancestors');
    if (!hdr(r, 'referrer-policy')) miss.push('Referrer-Policy');
    if (!hdr(r, 'content-security-policy') && !hdr(r, 'content-security-policy-report-only')) miss.push('Content-Security-Policy(-Report-Only)');
    add(miss.length ? 'FAIL' : 'PASS', `هدرهای امنیتی ${u}`, miss.length ? 'ناقص: ' + miss.join(', ') : '');
    if (u.startsWith('/api/')) add(/no-store/i.test(hdr(r, 'cache-control') || '') ? 'PASS' : 'FAIL', `Cache-Control no-store روی ${u.split('?')[0]}`, hdr(r, 'cache-control') || '(ندارد)');
  }

  // 6) ورودی نامعتبر عمومی: ۴۰۰ و بدون نشت
  { const { r, text } = await call('GET', '/api/track?code=abc'); leak('GET /api/track', text); add(r.status === 400 ? 'PASS' : 'FAIL', 'GET /api/track با کد نامعتبر → 400', `status=${r.status}`); }
  { const { r, text } = await call('GET', '/api/track?code=ZZZZZZZZZZ'); leak('GET /api/track', text); add(r.status === 404 ? 'PASS' : 'WARN', 'GET /api/track با کد ناموجود → 404', `status=${r.status}`); }

  // 7) Callback پرداخت هرگز 2xx نباید بدهد وقتی داده جعلی/خالی است
  for (const method of ['GET', 'POST']) {
    const { r, text } = await call(method, '/api/pay/callback', { body: '{}' }); leak(`${method} /api/pay/callback`, text);
    add(r.status >= 400 && r.status < 500 || r.status === 503 ? 'PASS' : 'FAIL', `${method} /api/pay/callback با داده جعلی رد شود`, `status=${r.status}`);
  }

  // 8) صفحات محافظت‌شده بدون نشست: ریدایرکت/۴۰۱/۴۰۳ (۲۰۰ فقط WARN چون ممکن است صفحهٔ ورود باشد)
  for (const u of ['/super', '/dashboard', '/account', '/pay', '/documents/x']) {
    const { r } = await call('GET', u);
    add(r.status >= 300 && r.status < 400 || r.status === 401 || r.status === 403 ? 'PASS' : 'WARN', `صفحهٔ ${u} بدون نشست`, `status=${r.status}${hdr(r, 'location') ? ' → ' + hdr(r, 'location') : ''}`);
  }

  // 9) Rate limit (اختیاری)
  if (rate) {
    let n429 = 0; for (let i = 0; i < 45; i++) { const { r } = await call('GET', '/api/track?code=RATEPROBE1'); if (r.status === 429) { n429++; break; } }
    add(n429 ? 'PASS' : 'FAIL', 'Rate Limit روی /api/track (حد ۳۰ در دقیقه) فعال است', n429 ? '۴۲۹ دریافت شد' : 'پس از ۴۵ درخواست ۴۲۹ نیامد');
  } else add('WARN', 'Rate Limit بررسی نشد (با --rate اجرا کنید)');

  return finish(results);
}

function finish(results) {
  const c = { PASS: 0, WARN: 0, FAIL: 0 }; for (const x of results) c[x.level]++;
  return { counts: c, ok: c.FAIL === 0, results };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const base = process.argv.slice(2).find(a => /^https?:\/\//.test(a)) || process.env.BASE_URL || 'http://127.0.0.1:3000';
  const rate = process.argv.includes('--rate');
  const icon = { PASS: '\u2713 PASS', WARN: '! WARN', FAIL: '\u2717 FAIL' };
  const rep = await runSmoke({ base, rate, log: (l, n, d) => { if (l !== 'PASS' || process.env.SMOKE_VERBOSE) console.log(`${icon[l]}  ${n}${d ? '  — ' + d : ''}`); } });
  fs.writeFileSync('smoke-report.json', JSON.stringify({ base, at: new Date().toISOString(), ...rep }, null, 2));
  console.log(`\nBASE=${base}  PASS=${rep.counts.PASS} WARN=${rep.counts.WARN} FAIL=${rep.counts.FAIL}  → smoke-report.json`);
  process.exit(rep.ok ? 0 : 1);
}
