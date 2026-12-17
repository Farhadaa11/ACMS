// بررسی مبدأ درخواست‌های تغییردهنده (دفاع در عمق روی SameSite=Lax). منطق خالص تا در middleware و تست یکسان باشد.
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
export function originAllowed(i: { method: string; origin?: string | null; secFetchSite?: string | null; hosts: (string | null | undefined)[] }): boolean {
  if (SAFE.has(i.method.toUpperCase())) return true;
  if (i.secFetchSite === 'cross-site') return false;
  const o = (i.origin || '').trim();
  // Stage 25: درخواست هم‌سایت (زیردامنهٔ دیگر) بدون Origin قابل اتکا نیست؛ رد می‌شود.
  if (!o && i.secFetchSite === 'same-site') return false;
  if (!o) return true; // کلاینت غیرمرورگری (curl/سرور) Origin ندارد؛ کوکی نشست آن‌ها از مرورگر قربانی نمی‌آید
  if (o === 'null') return false;
  let host: string; try { host = new URL(o).host.toLowerCase(); } catch { return false; }
  return i.hosts.some(h => !!h && h.toLowerCase() === host);
}

/** مسیر cron از بررسی Origin معاف است، ولی فقط وقتی هدر Authorization (Bearer) دارد؛ اعتبار secret را خود route می‌سنجد. */
export function cronExempt(pathname: string, authHeader: string | null | undefined): boolean {
  return pathname.startsWith('/api/cron/') && /^Bearer\s+\S+/.test(authHeader ?? '');
}
