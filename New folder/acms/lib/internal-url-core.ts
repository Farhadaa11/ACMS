// آدرس پایهٔ فراخوانی‌های داخلی سرور (مثلاً middleware → /api/seo/redirect).
// هرگز از هدر Host درخواست ساخته نمی‌شود (جلوگیری از SSRF با جعل Host)؛ فقط از env که اپراتور تنظیم کرده.
export function internalBaseUrl(env: {ACMS_INTERNAL_URL?: string; APP_URL?: string}, requestUrl: string): string {
  for (const raw of [env.ACMS_INTERNAL_URL, env.APP_URL]) {
    if (!raw) continue;
    try {
      const u = new URL(raw);
      if ((u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password) return u.origin;
    } catch { /* مقدار نامعتبر نادیده گرفته می‌شود */ }
  }
  return requestUrl; // فقط وقتی هیچ‌کدام تنظیم نیست (توسعهٔ محلی). در production، APP_URL اجباری است.
}
