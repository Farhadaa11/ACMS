// منطق خالص CSP مبتنی بر nonce (بدون وابستگی به Next) تا middleware و تست‌ها یک پیاده‌سازی داشته باشند.
// Stage 25 — حذف unsafe-eval در production و unsafe-inline از script-src.
export type CspOptions = { nonce: string; production: boolean; preview: boolean };

/** nonce تصادفی ۱۲۸ بیتی (base64) با Web Crypto؛ در Edge runtime هم کار می‌کند. */
export function makeNonce(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}

export function buildCsp(o: CspOptions): string {
  if (!/^[A-Za-z0-9+/=]{16,}$/.test(o.nonce)) throw new Error('invalid CSP nonce');
  // 'wasm-unsafe-eval' فقط برای WebAssembly (مدل چهره) لازم است و eval جاوااسکریپت را مجاز نمی‌کند.
  // 'unsafe-eval' فقط در توسعه (React refresh) مجاز است.
  const script = ["'self'", `'nonce-${o.nonce}'`, "'strict-dynamic'", "'wasm-unsafe-eval'"];
  if (!o.production) script.push("'unsafe-eval'");
  return [
    "default-src 'self'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    // استثنای مستند: استایل inline (تم پویا و style attribute در React) — خطر آن بسیار کمتر از script است.
    "style-src 'self' 'unsafe-inline'",
    'script-src ' + script.join(' '),
    "connect-src 'self'",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    o.preview ? "frame-ancestors 'self'" : "frame-ancestors 'none'",
  ].join('; ');
}

/** بخش کم‌ریسک که همیشه اجباری است (حتی وقتی سیاست کامل Report-Only است). */
export function alwaysEnforcedCsp(preview: boolean): string {
  return "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors " + (preview ? "'self'" : "'none'");
}

export type CspHeaders = { enforced: Record<string, string>; request: Record<string, string> };

/**
 * enforce=false (پیش‌فرض، Rollout امن): سیاست کامل فقط Report-Only؛ enforce=true: Content-Security-Policy کامل.
 * هدر درخواست x-nonce و CSP برای Next است تا nonce را به اسکریپت‌های خودش تزریق کند.
 */
export function cspHeaders(o: CspOptions & { enforce: boolean }): CspHeaders {
  const full = buildCsp(o);
  const enforced: Record<string, string> = o.enforce
    ? { 'Content-Security-Policy': full }
    : { 'Content-Security-Policy': alwaysEnforcedCsp(o.preview), 'Content-Security-Policy-Report-Only': full };
  return { enforced, request: { 'x-nonce': o.nonce, 'Content-Security-Policy': full } };
}
