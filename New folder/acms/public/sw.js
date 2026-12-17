/* ACMS Service Worker — نسخه را با هر انتشار تغییر دهید تا کش قدیمی پاک شود.
 * سیاست: فقط پوستهٔ آفلاین و فایل‌های ایستای عمومی کش می‌شوند.
 * هرگز کش نمی‌شود: /api، صفحات احراز‌هویت‌شده، مدارک، توکن‌ها، پرداخت، رسانهٔ خصوصی. */
const VERSION = 'acms-sw-v1';
const SHELL_CACHE = VERSION + '-shell';
const STATIC_CACHE = VERSION + '-static';
const OFFLINE_URL = '/offline';
const SHELL_ASSETS = [OFFLINE_URL, '/icons/icon-192.png', '/icons/icon-512.png'];
const NEVER_CACHE = ['/api', '/dashboard', '/exchange', '/account', '/visa', '/documents', '/super', '/messenger', '/pay', '/change-password', '/login', '/register', '/signup'];
const isNever = (p) => NEVER_CACHE.some((x) => p === x || p.startsWith(x + '/'));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL_ASSETS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return; // هیچ درخواست تغییردهنده‌ای دست‌کاری یا صف نمی‌شود (عملیات آفلاین «موفق» نمایش داده نمی‌شود).
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api')) return; // شبکه، بدون کش

  // ناوبری: همیشه از شبکه؛ فقط در قطع اتصال صفحهٔ آفلاین عمومی نشان داده می‌شود (هیچ صفحهٔ کاربری کش نمی‌شود).
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error()));
    return;
  }

  // فایل‌های ایستای ساخت Next (نام هش‌دار، عمومی و بدون داده‌ٔ کاربر) و آیکون‌ها: cache-first.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    if (isNever(url.pathname)) return;
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    })());
  }
});
