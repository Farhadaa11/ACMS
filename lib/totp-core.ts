// هستهٔ خالص احراز هویت دومرحله‌ای (TOTP طبق RFC 6238 / RFC 4226) بدون وابستگی به دیتابیس.
// SHA-1 و ۶ رقم و گام ۳۰ ثانیه‌ای: تنظیمات پیش‌فرضی که همهٔ برنامه‌های احراز هویت (Google/Microsoft Authenticator، Aegis، ...) می‌پذیرند.
import {createHmac, randomBytes, randomInt, timingSafeEqual} from 'crypto';

export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;
/** پذیرش یک گام قبل/بعد برای اختلاف ساعت؛ بیشتر از این سطح حمله را بی‌دلیل بزرگ می‌کند. */
export const TOTP_WINDOW = 1;
export const SECRET_BYTES = 20; // ۱۶۰ بیت؛ حداقل پیشنهادی RFC 4226
export const RECOVERY_CODE_COUNT = 8;

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx < 0) throw new Error('INVALID_BASE32');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export const generateSecret = (): string => base32Encode(randomBytes(SECRET_BYTES));

/** شمارندهٔ زمانی (گام) برای یک لحظه. */
export const stepAt = (nowMs: number): number => Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);

/** HOTP (RFC 4226) با truncation پویا. */
export function hotp(secretBase32: string, counter: number): string {
  const key = base32Decode(secretBase32);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac('sha1', key).update(msg).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const bin =
    ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(bin % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

export const totp = (secretBase32: string, nowMs = Date.now()): string => hotp(secretBase32, stepAt(nowMs));

/** ارقام فارسی/عربی را به لاتین برمی‌گرداند و هرچه رقم نیست حذف می‌کند (کاربر ممکن است با کیبورد فارسی تایپ کند). */
export function normalizeCode(input: unknown): string {
  return String(input ?? '')
    .replace(/[۰-۹]/g, (c) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
    .replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    .replace(/\D/g, '');
}

const safeEqual = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * کد را در پنجرهٔ مجاز بررسی می‌کند و شمارندهٔ گام منطبق را برمی‌گرداند (یا null).
 * `lastUsedStep`: گام آخرین کد پذیرفته‌شده؛ هر گام کمتر/مساوی آن رد می‌شود تا کدِ دیده‌شده (shoulder-surfing،
 * ضبط شبکه) قابل استفادهٔ دوباره نباشد. هر سه گام همیشه محاسبه می‌شوند تا زمان پاسخ به نتیجه وابسته نشود.
 */
export function verifyTotp(
  secretBase32: string,
  codeInput: unknown,
  nowMs = Date.now(),
  lastUsedStep: number | null = null,
): number | null {
  const code = normalizeCode(codeInput);
  if (code.length !== TOTP_DIGITS) return null;
  const current = stepAt(nowMs);
  let matched: number | null = null;
  for (let delta = -TOTP_WINDOW; delta <= TOTP_WINDOW; delta++) {
    const step = current + delta;
    if (safeEqual(hotp(secretBase32, step), code) && (lastUsedStep === null || step > lastUsedStep)) {
      matched = matched === null ? step : Math.max(matched, step);
    }
  }
  return matched;
}

/** URI استاندارد otpauth برای QR/ورود دستی. secret فقط یک‌بار هنگام ثبت‌نام نمایش داده می‌شود. */
export function otpauthUri(secretBase32: string, account: string, issuer = 'ACMS'): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const q = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${q.toString()}`;
}

// ---- کدهای بازیابی (یک‌بارمصرف) ----
// الفبای بدون نویسه‌های مشابه (0/O، 1/I/L)؛ ۱۰ نویسه ≈ ۵۰ بیت آنتروپی.
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  return Array.from({length: count}, () => {
    let raw = '';
    for (let i = 0; i < 10; i++) raw += RECOVERY_ALPHABET[randomInt(0, RECOVERY_ALPHABET.length)];
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
}

export const normalizeRecoveryCode = (input: unknown): string =>
  String(input ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** HMAC با کلید سرور؛ کد خام ذخیره نمی‌شود. */
export const hashRecoveryCode = (code: string, key: string): string =>
  createHmac('sha256', key).update('mfa-recovery:' + normalizeRecoveryCode(code)).digest('hex');

/** اندیس کد منطبق در فهرست هش‌ها یا -1. مقایسه روی همهٔ ورودی‌ها انجام می‌شود (زمان ثابت). */
export function findRecoveryCode(hashes: string[], codeInput: unknown, key: string): number {
  const candidate = hashRecoveryCode(String(codeInput ?? ''), key);
  let found = -1;
  hashes.forEach((h, i) => {
    if (safeEqual(h, candidate)) found = i;
  });
  return found;
}

/** آیا ورودی شکل «کد بازیابی» دارد (۱۰ نویسهٔ الفبایی-عددی) و نه کد ۶ رقمی؟ */
export const looksLikeRecoveryCode = (input: unknown): boolean => /^[A-Z0-9]{10}$/.test(normalizeRecoveryCode(input));
