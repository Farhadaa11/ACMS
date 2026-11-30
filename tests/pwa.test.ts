import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync, statSync} from 'node:fs';
import vm from 'node:vm';

const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('manifest: standalone, scope, installable icons incl. maskable', () => {
  const s = read('app/manifest.ts');
  assert.match(s, /display: 'standalone'/);
  assert.match(s, /start_url/);
  assert.match(s, /purpose: 'maskable'/);
  for (const f of ['icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png']) {
    assert.ok(existsSync(new URL('../public/icons/' + f, import.meta.url)), f);
    const b = readFileSync(new URL('../public/icons/' + f, import.meta.url));
    assert.equal(b.subarray(1, 4).toString(), 'PNG');
    assert.ok(statSync(new URL('../public/icons/' + f, import.meta.url)).size > 300);
  }
});

test('service worker: sensitive paths never cached, only GET, no API interception', () => {
  const sw = read('public/sw.js');
  for (const p of ['/api', '/documents', '/pay', '/login', '/dashboard', '/super']) assert.ok(sw.includes("'" + p + "'"), p);
  assert.match(sw, /req\.method !== 'GET'\) return/);
  assert.match(sw, /startsWith\('\/api'\)\) return/);
  assert.match(sw, /OFFLINE_URL/);
  assert.ok(!/cache\.put\(req.*navigate/.test(sw));
});

// اجرای واقعی SW در یک sandbox ساختگی: ناوبری آفلاین → صفحهٔ آفلاین؛ /api و POST دست‌نخورده؛ نسخهٔ قدیمی کش پاک می‌شود.
function loadSw() {
  const listeners: Record<string, (e: any) => void> = {};
  const store = new Map<string, Map<string, any>>();
  const caches = {
    open: async (n: string) => { if (!store.has(n)) store.set(n, new Map()); const m = store.get(n)!; return {addAll: async (u: string[]) => u.forEach((x) => m.set(x, 'cached:' + x)), match: async (r: any) => m.get(typeof r === 'string' ? r : r.url), put: async (r: any, v: any) => m.set(r.url, v)}; },
    match: async (u: string) => { for (const m of store.values()) if (m.has(u)) return m.get(u); },
    keys: async () => [...store.keys()],
    delete: async (k: string) => store.delete(k),
  };
  const self: any = {location: {origin: 'https://acms.test'}, addEventListener: (t: string, f: any) => (listeners[t] = f), clients: {claim: async () => {}}, skipWaiting: () => { self.skipped = true; }};
  const ctx = vm.createContext({self, caches, URL, Response: class { static error() { return 'ERR'; } }, fetch: async () => { throw new Error('offline'); }});
  vm.runInContext(read('public/sw.js'), ctx);
  return {listeners, store, caches, self};
}
const fetchEvt = (url: string, method = 'GET', mode = 'cors') => { let p: any; return {request: {url, method, mode}, respondWith: (x: any) => (p = x), get p() { return p; }}; };

test('SW runtime: install precaches offline shell; offline navigation gets /offline; API and POST untouched', async () => {
  const {listeners, store} = loadSw();
  let wait: any; await listeners.install({waitUntil: (p: any) => (wait = p)}); await wait;
  assert.ok([...store.values()].some((m) => m.has('/offline')));
  const nav = fetchEvt('https://acms.test/dashboard', 'GET', 'navigate'); listeners.fetch(nav);
  assert.equal(await nav.p, 'cached:/offline');
  const api = fetchEvt('https://acms.test/api/appointments'); listeners.fetch(api); assert.equal(api.p, undefined);
  const post = fetchEvt('https://acms.test/offline', 'POST'); listeners.fetch(post); assert.equal(post.p, undefined);
  const x = fetchEvt('https://evil.test/a.js'); listeners.fetch(x); assert.equal(x.p, undefined);
});

test('SW runtime: activate deletes old-version caches and keeps current', async () => {
  const {listeners, store} = loadSw();
  store.set('acms-sw-v0-shell', new Map()); store.set('other', new Map());
  let wait: any; await listeners.install({waitUntil: (p: any) => (wait = p)}); await wait;
  await listeners.activate({waitUntil: (p: any) => (wait = p)}); await wait;
  assert.ok(!store.has('acms-sw-v0-shell') && !store.has('other') && store.has('acms-sw-v1-shell'));
});

test('client + layout wiring: registers SW only in production, online banner, iOS hint, update flow', () => {
  const c = read('components/pwa/PwaClient.tsx');
  assert.match(c, /NODE_ENV === 'production'/);
  assert.match(c, /beforeinstallprompt/);
  assert.match(c, /Add to Home Screen/);
  assert.match(c, /SKIP_WAITING/);
  assert.match(c, /addEventListener\('offline'/);
  assert.match(read('app/layout.tsx'), /<PwaClient\/>/);
  assert.match(read('next.config.mjs'), /Service-Worker-Allowed/);
  assert.match(read('app/offline/page.tsx'), /force-static/);
});

test('calendar uniqueness SQL: partial index for global holidays + slot window + duplicate preflight', () => {
  const s = read('prisma/postgres-constraints/001_calendar_uniqueness.sql');
  assert.match(s, /ON "ConsulateHoliday" \("startsAt"\) WHERE "consulateId" IS NULL/);
  assert.match(s, /WHERE "consulateId" IS NOT NULL/);
  assert.match(s, /COALESCE\("serviceId",''\)/);
  assert.match(s, /RAISE EXCEPTION/);
  assert.ok(!/DROP |DELETE |TRUNCATE /i.test(s));
  assert.match(read('app/api/admin/holidays/route.ts'), /P2002/);
  assert.match(read('app/api/admin/appointment-slots/route.ts'), /P2002/);
});

test('branch API: timeZone validated (IANA) on create/update and returned in list', async () => {
  const s = read('app/api/admin/branches/route.ts');
  assert.match(s, /isValidTimeZone/);
  assert.match(s, /timeZone:c\.timeZone/);
  assert.match(s, /rest\.timeZone!==undefined/);
  assert.match(s, /d\.timeZone/);
  const {isValidTimeZone} = await import('../lib/tz-core');
  assert.equal(isValidTimeZone('Asia/Kabul'), true);
  assert.equal(isValidTimeZone('Asia/Tehran'), true);
  assert.equal(isValidTimeZone('Mars/Olympus'), false);
});

test('logout: cookie always cleared; server-side revocation bumps sessionVersion (opt-out env)', () => {
  const s = read('app/api/auth/logout/route.ts');
  assert.match(s, /sessionVersion: \{increment: 1\}/);
  assert.match(s, /LOGOUT_REVOKES_ALL_SESSIONS/);
  assert.match(s, /cookies\(\)\)\.delete\('acms_session'\)/);
  assert.match(s, /catch \{/);
  // getSession همچنان نسخهٔ نشست را با توکن مقایسه می‌کند
  assert.match(read('lib/auth.ts'), /u\.sessionVersion !== /);
});

test('BranchPanel: timeZone field wired (default, input, empty value never sent as null)', () => {
  const s = read('components/super/BranchPanel.tsx');
  assert.match(s, /timeZone:'Asia\/Tehran'/);
  assert.match(s, /inp\('timeZone'/);
  assert.match(s, /if\(!body\.timeZone\)delete body\.timeZone/);
});


test('homepage app download section: Android APK appears only when published; iPhone uses PWA instructions', () => {
  const c = read('components/InstallAppSection.tsx');
  assert.match(read('components/HomeClient.tsx'), /<InstallAppSection\/>/);
  const home = read('components/HomeClient.tsx');
  assert.ok(home.indexOf('</footer>') < home.indexOf('<InstallAppSection/>'), 'ACMS MOBILE section must be below the footer, not in the header');
  assert.match(c, /fetch\('\/downloads\/acms-android\.apk', \{method: 'HEAD'/);
  assert.match(c, /دانلود اپلیکیشن اندروید \(APK\)/);
  assert.match(c, /Add to Home Screen/);
  assert.match(c, /beforeinstallprompt/);
  assert.match(c, /Safari/);
});
