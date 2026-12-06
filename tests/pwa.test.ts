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


test('homepage app download modal: stays closed initially, supports accessible dismissal, and gates APK on availability', () => {
  const c = read('components/InstallAppSection.tsx');
  const home = read('components/HomeClient.tsx');
  assert.equal((home.match(/<InstallAppSection\b/g) || []).length, 1, 'homepage must render exactly one app download section');
  assert.match(home, /id="news"[\s\S]*?id="tariffs"[\s\S]*?<\/section>\s*<InstallAppSection webAppUrl=\{webAppUrl\}\/>\s*<footer/, 'informational section must sit directly between tariffs and footer');
  const header = home.slice(home.indexOf('<header'), home.indexOf('</header>'));
  assert.equal((header.match(/className="appDownloadMenu"/g) || []).length, 1, 'header contains exactly one app download navigation action');
  assert.match(header, /className="appDownloadMenu"[^>]*aria-haspopup="dialog"/, 'navigation action opens the modal');
  assert.match(header, /دریافت اپلیکیشن/, 'navigation action uses the requested label');
  assert.doesNotMatch(header, /<a[^>]*href="#download-app"/, 'legacy download link is removed');
  assert.match(header, /n\.href!=='#download-app'[\s\S]*دانلود اپلیکیشن/, 'legacy theme menu entries are filtered to prevent duplicates');
  const infoSectionStart = c.indexOf('<section id="download-app"');
  const infoSectionEnd = c.indexOf('</section>', infoSectionStart);
  const infoSection = c.slice(infoSectionStart, infoSectionEnd);
  assert.ok(infoSectionStart >= 0 && infoSectionEnd > infoSectionStart, 'informational section is present');
  assert.doesNotMatch(infoSection, /<(?:button|a)\b/, 'informational section contains no download or navigation controls');
  assert.match(c, /style=\{\{order: 99\}\}/, 'section remains before the footer in theme-driven flex ordering');
  assert.match(c, /const \[modalOpen, setModalOpen\] = useState\(false\)/, 'modal starts hidden');
  assert.match(c, /createPortal\(/, 'modal is rendered in a portal');
  assert.match(c, /<style jsx global>/, 'portal modal styles are global so they apply outside the component subtree');
  assert.match(c, /role="dialog"[\s\S]*?aria-modal="true"/, 'modal exposes dialog semantics');
  assert.match(c, /window\.addEventListener\(APP_DOWNLOAD_MODAL_EVENT, onOpenRequest\)/, 'modal opens only from the navigation event');
  assert.match(home, /new CustomEvent\(APP_DOWNLOAD_MODAL_EVENT/, 'navigation dispatches the modal-open event');
  assert.match(c, /className="acms-download-close" onClick=\{closeModal\}/, 'close button dismisses modal');
  assert.match(c, /event\.target === event\.currentTarget[\s\S]*?closeModal\(\)/, 'backdrop closes while modal clicks do not');
  assert.match(c, /event\.key === 'Escape'[\s\S]*?closeModalRef\.current\(\)/, 'Escape closes modal');
  assert.match(c, /body\.style\.overflow = 'hidden'/, 'background scrolling is locked');
  assert.match(c, /root\.style\.scrollBehavior = 'auto'[\s\S]*?window\.scrollTo\(0, scrollY\)/, 'closing restores the previous page position without smooth-scroll delay');
  assert.match(c, /fetch\(APK_URL, \{method: 'HEAD', cache: 'no-store'\}\)/, 'availability is checked against the existing APK path');
  assert.match(c, /response\.ok \? 'available' : 'unavailable'/);
  assert.match(c, /apkState === 'available'[\s\S]*?href=\{APK_URL\} download/);
  assert.match(c, /unavailable: 'فایل نصب اپلیکیشن هنوز منتشر نشده است\.'/);
  assert.match(c, /webAppUrl && <div className="acms-app-info-address"/, 'configured web URL is displayed only when available');
  assert.match(c, /webAction: 'ورود به نسخهٔ وب'/);
  assert.match(c, /COPY: Record<Lang,/, 'copy is localized for supported languages');
  assert.match(c, /dir=\{dir\}/, 'modal content follows the active language direction');
  assert.match(c, /acms-app-info-grid,[\s\S]*?acms-app-guide-grid \{ grid-template-columns: minmax\(0, 1fr\); \}/, 'informational cards stack on mobile');
  assert.match(c, /@media \(max-width: 760px\)/);
  assert.match(c, /@media \(max-width: 480px\)/);
  assert.match(c, /beforeinstallprompt/);
  assert.match(c, /Safari/);
});
