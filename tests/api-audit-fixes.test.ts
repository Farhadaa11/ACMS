import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {internalBaseUrl} from '../lib/internal-url-core';
import {createTtlCache, createWriteThrottle} from '../lib/seo-redirect-core';
import {checkTariffStart, isUniqueViolation} from '../lib/tariff-write-core';

const src = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// ---- F2: آدرس داخلی هرگز از Host درخواست ساخته نمی‌شود ----
test('internalBaseUrl: ACMS_INTERNAL_URL بر APP_URL و هر دو بر آدرس درخواست مقدم‌اند', () => {
  assert.equal(internalBaseUrl({ACMS_INTERNAL_URL: 'http://127.0.0.1:3000/x?y=1', APP_URL: 'https://a.example'}, 'https://evil.test/p'), 'http://127.0.0.1:3000');
  assert.equal(internalBaseUrl({APP_URL: 'https://consulate.example/path'}, 'https://evil.test/p'), 'https://consulate.example');
});
test('internalBaseUrl: مقدار نامعتبر/ناامن نادیده گرفته می‌شود و فقط بدون env به آدرس درخواست برمی‌گردد', () => {
  assert.equal(internalBaseUrl({ACMS_INTERNAL_URL: 'javascript:alert(1)', APP_URL: 'https://ok.example'}, 'https://evil.test/'), 'https://ok.example');
  assert.equal(internalBaseUrl({ACMS_INTERNAL_URL: 'http://u:p@10.0.0.1', APP_URL: 'not a url'}, 'http://localhost:3000/a'), 'http://localhost:3000/a');
  assert.equal(internalBaseUrl({}, 'http://localhost:3000/a'), 'http://localhost:3000/a');
});

// ---- F1: کش و مهار نوشتن ----
test('createTtlCache: کش‌شدن، انقضا و سقف اندازه (شامل مقدار null)', () => {
  let t = 1000; const c = createTtlCache<string | null>(30_000, 2, () => t);
  assert.deepEqual(c.get('a'), {hit: false});
  c.set('a', null); assert.deepEqual(c.get('a'), {hit: true, value: null});
  t += 29_999; assert.equal(c.get('a').hit, true);
  t += 2; assert.equal(c.get('a').hit, false);
  c.set('x', '1'); c.set('y', '2'); c.set('z', '3'); assert.ok(c.size() <= 2);
});
test('createWriteThrottle: حداکثر یک نوشتن در هر بازه برای هر کلید', () => {
  let t = 0; const w = createWriteThrottle(30_000, 100, () => t);
  assert.equal(w.shouldWrite('r1'), true); assert.equal(w.shouldWrite('r1'), false);
  assert.equal(w.shouldWrite('r2'), true);
  t = 29_999; assert.equal(w.shouldWrite('r1'), false);
  t = 30_000; assert.equal(w.shouldWrite('r1'), true);
});
test('createWriteThrottle: ۱۰۰۰۰ درخواست روی یک ردیف ⇒ فقط ۱ نوشتن', () => {
  const w = createWriteThrottle(30_000, 100, () => 5);
  let n = 0; for (let i = 0; i < 10_000; i++) if (w.shouldWrite('same')) n++;
  assert.equal(n, 1);
});

// ---- تعرفه ----
test('checkTariffStart: تاریخ نامعتبر و شروع نه‌بعد از نسخهٔ قبلی رد می‌شود', () => {
  const prev = new Date('2026-01-10T00:00:00Z');
  assert.equal(checkTariffStart(null, new Date('2026-01-01')).ok, true);
  assert.equal(checkTariffStart(prev, new Date('2026-02-01')).ok, true);
  const same = checkTariffStart(prev, new Date(prev)); assert.equal(same.ok, false); assert.equal((same as any).code, 'NOT_AFTER_PREVIOUS');
  assert.equal(checkTariffStart(prev, new Date('2025-12-01')).ok, false);
  const bad = checkTariffStart(null, new Date('nope')); assert.equal(bad.ok, false); assert.equal((bad as any).code, 'INVALID_DATE');
});
test('isUniqueViolation: فقط P2002', () => {
  assert.equal(isUniqueViolation({code: 'P2002'}), true);
  assert.equal(isUniqueViolation({code: 'P2025'}), false);
  assert.equal(isUniqueViolation(null), false); assert.equal(isUniqueViolation(new Error('x')), false);
});

// ---- wiring ایستا ----
test('wiring: middleware از internalBaseUrl استفاده می‌کند و آدرس ریدایرکت از req.url ساخته نمی‌شود', () => {
  const m = src('middleware.ts');
  assert.match(m, /internalBaseUrl\(\{ACMS_INTERNAL_URL:process\.env\.ACMS_INTERNAL_URL,APP_URL:process\.env\.APP_URL\},req\.url\)/);
  assert.ok(!/\/api\/seo\/redirect\?path='\+encodeURIComponent\(pathname\),req\.url\)/.test(m), 'fetch داخلی نباید مستقیم از req.url ساخته شود');
});
test('wiring: seo/redirect کش و مهار نوشتن دارد و بی‌قید increment نمی‌کند', () => {
  const s = src('app/api/seo/redirect/route.ts');
  assert.match(s, /createTtlCache/); assert.match(s, /hitWrites\.shouldWrite\(r\.id\)/);
  assert.ok(!/\n\s*db\.redirect\.update\(/.test(s.replace(/hitWrites\.shouldWrite\(r\.id\)\)db\.redirect\.update\(/, '')), 'نوشتن بدون throttle نباید باشد');
});
test('wiring: تعرفه — خطای تعرفهٔ هم‌زمان ۴۰۹ و تاریخ شروع نامعتبر ۴۰۰', () => {
  const s = src('app/api/admin/tariffs/route.ts');
  assert.match(s, /checkTariffStart\(prev\?\.startsAt\?\?null,starts\)/);
  assert.match(s, /if\(!chk\.ok\)throw new TariffInputError\(chk\.message\)/);
  assert.match(s, /isUniqueViolation\(e\)\)return NextResponse\.json\(.*status:409/s);
  assert.match(s, /TariffInputError\)return badInput/);
});
test('wiring: خوانش‌های عمومی هدر کش دارند', () => {
  for (const p of ['app/api/announcements/route.ts', 'app/api/theme/route.ts', 'app/api/tariffs/route.ts'])
    assert.match(src(p), /s-maxage=60/, p);
});
test('wiring: compose آدرس داخلی ثابت می‌دهد', () => {
  assert.match(src('compose.yaml'), /ACMS_INTERNAL_URL:\s*http:\/\/127\.0\.0\.1:3000/);
});
