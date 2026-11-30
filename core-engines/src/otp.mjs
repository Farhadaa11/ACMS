// ورود با OTP پیامکی. فقط هش کد ذخیره می‌شود؛ کد خام فقط یک‌بار به sms.send می‌رود.
// پورت‌ها (تزریقی): store {create,attempt,consume}، sms {send}، limiter {allow}، findUserByPhone. در production باید پیاده‌سازی واقعی (DB/Redis/سرویس‌دهنده) بدهید.
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
export const OTP_DEFAULTS = Object.freeze({ digits: 6, ttlSec: 120, maxAttempts: 5, resendCooldownSec: 60, maxSendsPerPhonePer15Min: 3, maxSendsPerIpPer15Min: 10 });
const WIN = 15 * 60_000;
const faDigits = (s) => String(s ?? '').replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x06f0).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x0660);
/** E.164. ۰۰ در ابتدا به + تبدیل می‌شود؛ شمارهٔ محلی (با ۰ ابتدایی) بدون defaultCountryCode رد می‌شود (کشور حدس زده نمی‌شود). */
export function normalizePhone(raw, { defaultCountryCode } = {}) {
  let s = faDigits(raw).replace(/[\s\-().]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (!s.startsWith('+')) {
    if (s.startsWith('0') && defaultCountryCode && /^\d{1,3}$/.test(defaultCountryCode)) s = '+' + defaultCountryCode + s.slice(1);
    else return { ok: false, code: 'PHONE_COUNTRY_REQUIRED' };
  }
  return /^\+[1-9]\d{7,14}$/.test(s) ? { ok: true, e164: s } : { ok: false, code: 'PHONE_FORMAT' };
}
export const maskPhone = (e164) => (e164 && e164.length > 6 ? e164.slice(0, 3) + '*'.repeat(e164.length - 6) + e164.slice(-3) : '***');
const secretOk = (p) => typeof p === 'string' && p.length >= 32;
const mac = (pepper, domain, v) => createHmac('sha256', pepper).update(domain + ':' + v).digest('hex');
const eq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
export const generateOtp = (digits = 6, rng = randomInt) => String(rng(0, 10 ** digits)).padStart(digits, '0');
export const smsText = (code, ttlSec) => `کد ورود ACMS: ${code}\nاعتبار: ${Math.round(ttlSec / 60)} دقیقه. این کد را به هیچ‌کس ندهید.`; // بدون نام/شماره سند/اطلاعات هویتی
/** درخواست کد. برای شمارهٔ ناشناس همان پاسخ موفق عمومی برمی‌گردد (ضد enumeration) ولی پیامکی ارسال نمی‌شود. */
export async function requestLoginOtp({ phone, ip, deviceId, pepper, store, sms, limiter, findUserByPhone, now = Date.now, opts = {}, defaultCountryCode }) {
  const o = { ...OTP_DEFAULTS, ...opts };
  if (!secretOk(pepper)) throw new Error('OTP_PEPPER_REQUIRED');
  const p = normalizePhone(phone, { defaultCountryCode }); if (!p.ok) return { ok: false, code: p.code };
  const phoneKey = mac(pepper, 'phone', p.e164);
  const checks = [[`otp:phone:${phoneKey}`, o.maxSendsPerPhonePer15Min], [`otp:ip:${mac(pepper, 'ip', ip ?? 'unknown')}`, o.maxSendsPerIpPer15Min]];
  if (deviceId) checks.push([`otp:dev:${mac(pepper, 'dev', deviceId)}`, o.maxSendsPerPhonePer15Min]);
  const cool = await limiter.allow(`otp:cool:${phoneKey}`, 1, o.resendCooldownSec * 1000);
  if (!cool.ok) return { ok: false, code: 'RESEND_TOO_SOON', retryAfterSec: cool.retryAfterSec ?? o.resendCooldownSec };
  for (const [k, lim] of checks) { const r = await limiter.allow(k, lim, WIN); if (!r.ok) return { ok: false, code: 'RATE_LIMITED', retryAfterSec: r.retryAfterSec ?? 900 }; }
  const challengeId = randomBytes(32).toString('base64url');
  const generic = { ok: true, challengeId, expiresInSec: o.ttlSec, resendAfterSec: o.resendCooldownSec };
  const user = await findUserByPhone(p.e164);
  if (!user) return generic;                       // هیچ رکوردی ساخته و هیچ پیامکی فرستاده نمی‌شود؛ verify همین id را رد می‌کند
  const code = generateOtp(o.digits);
  const idHash = mac(pepper, 'otp-id', challengeId);
  await store.create({ idHash, userId: user.id, codeHash: mac(pepper, 'otp-code', challengeId + ':' + code), expiresAt: now() + o.ttlSec * 1000, attempts: 0, maxAttempts: o.maxAttempts, consumedAt: null });
  try { await sms.send({ to: p.e164, text: smsText(code, o.ttlSec) }); }
  catch { await store.consume(idHash); return { ok: false, code: 'SMS_SEND_FAILED' }; }   // چالش باطل می‌شود؛ کد لو نمی‌رود
  return generic;
}
/** تأیید کد. شمارش تلاش قبل از مقایسه و اتمیک است؛ مصرف یک‌بار؛ خطای عمومی برای id ناشناخته. */
export async function verifyLoginOtp({ challengeId, code, pepper, store, now = Date.now }) {
  if (!secretOk(pepper)) throw new Error('OTP_PEPPER_REQUIRED');
  if (typeof challengeId !== 'string' || challengeId.length < 20 || challengeId.length > 128) return { ok: false, code: 'OTP_INVALID' };
  const entered = faDigits(code).trim(); if (!/^\d{4,10}$/.test(entered)) return { ok: false, code: 'OTP_INVALID' };
  const idHash = mac(pepper, 'otp-id', challengeId);
  const rec = await store.attempt(idHash);                     // attempts++ اتمیک و برگرداندن رکورد (یا null)
  if (!rec || rec.consumedAt) return { ok: false, code: 'OTP_INVALID' };
  if (now() > rec.expiresAt) return { ok: false, code: 'OTP_EXPIRED' };
  if (rec.attempts > rec.maxAttempts) return { ok: false, code: 'OTP_LOCKED' };
  if (!eq(rec.codeHash, mac(pepper, 'otp-code', challengeId + ':' + entered))) return { ok: false, code: 'OTP_INVALID', attemptsLeft: Math.max(0, rec.maxAttempts - rec.attempts) };
  if (!(await store.consume(idHash))) return { ok: false, code: 'OTP_INVALID' };   // رقابت دو درخواست هم‌زمان: فقط یکی برنده است
  return { ok: true, userId: rec.userId };
}
