// کش کوتاه‌مدت و مهار نوشتن شمارندهٔ hits برای /api/seo/redirect (در حافظهٔ هر پردازه؛ بدون نیاز به دیتابیس).
// هدف: درخواست‌های عمومی/جعلی نتوانند به ازای هر درخواست یک نوشتن یا خواندن در دیتابیس ایجاد کنند.
export function createTtlCache<V>(ttlMs: number, max: number, now: () => number = Date.now) {
  const m = new Map<string, {v: V; exp: number}>();
  return {
    get(k: string): {hit: true; value: V} | {hit: false} {
      const e = m.get(k);
      if (!e || e.exp <= now()) { if (e) m.delete(k); return {hit: false}; }
      return {hit: true, value: e.v};
    },
    set(k: string, v: V) { if (m.size >= max) m.clear(); m.set(k, {v, exp: now() + ttlMs}); },
    size: () => m.size,
  };
}
/** حداکثر یک نوشتن در هر بازه برای هر کلید؛ شمارندهٔ hits تقریبی می‌شود ولی بار روی دیتابیس محدود است. */
export function createWriteThrottle(intervalMs: number, max: number, now: () => number = Date.now) {
  const last = new Map<string, number>();
  return {
    shouldWrite(k: string): boolean {
      const t = now(); const p = last.get(k);
      if (p !== undefined && t - p < intervalMs) return false;
      if (last.size >= max) last.clear();
      last.set(k, t); return true;
    },
  };
}
