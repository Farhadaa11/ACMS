// منطق خالص HTTP (بدون Next و بدون دیتابیس) تا سرور و تست‌ها از یک پیاده‌سازی استفاده کنند.
import {timingSafeEqual} from 'crypto';

/**
 * IP کلاینت از هدر X-Forwarded-For.
 * مقادیر سمت چپ زنجیره را خود کلاینت می‌تواند جعل کند؛ فقط ورودی‌ای معتبر است که پراکسی‌های مورد اعتماد
 * خودمان اضافه کرده‌اند. بنابراین «hops»‌امین مقدار از انتها خوانده می‌شود (پیش‌فرض ۱ = یک reverse proxy مثل nginx).
 * اگر هدری نبود، x-real-ip و در نهایت 'unknown'.
 */
export function pickClientIp(xff: string | null | undefined, realIp: string | null | undefined, hops = 1): string {
  const chain = (xff ?? '').split(',').map(s => s.trim()).filter(Boolean);
  if (chain.length) {
    const i = Math.max(0, chain.length - Math.max(1, hops));
    return chain[i].slice(0, 64);
  }
  return (realIp ?? '').trim().slice(0, 64) || 'unknown';
}

export const trustedHops = (): number => {
  const n = Number(process.env.TRUSTED_PROXY_HOPS);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 1;
};

/** هدر «Authorization: Bearer <secret>» را با مقایسهٔ زمان‌ثابت می‌سنجد؛ secret کوتاه‌تر از ۲۴ نویسه همیشه رد می‌شود. */
export function bearerMatches(authHeader: string | null | undefined, secret: string | undefined): boolean {
  const s = secret ?? '';
  if (s.length < 24) return false;
  const a = Buffer.from(authHeader ?? '');
  const b = Buffer.from('Bearer ' + s);
  return a.length === b.length && timingSafeEqual(a, b);
}
