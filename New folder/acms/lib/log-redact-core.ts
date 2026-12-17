// پاک‌سازی متن لاگ/Audit: هیچ داده‌ی حساس (رمز، توکن، data-URL تصویر، بردار چهره، شماره مدرک بلند) در لاگ نمی‌ماند.
const RULES: [RegExp, string | ((m: string) => string)][] = [
  [/data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, '[data-url]'],
  [/\b(password|passwd|pwd|pass|token|secret|authorization|cookie|otp|code|descriptor|template)\s*[:=]\s*("[^"]*"|'[^']*'|[^\s,;&}]+)/gi, '$1=[redacted]'],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [redacted]'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g, '[jwt]'],
  [/\[(?:\s*-?\d+\.\d+\s*,){15,}[^\]]*\]/g, '[vector]'],
  // دنبالهٔ طولانی شبیه base64/hex (کلید، توکن، داده‌ی باینری)؛ تکرار ساده‌ی یک نویسه (مثل «xxxx…») بلوب نیست و فقط کوتاه می‌شود.
  [/[A-Za-z0-9+/=_-]{80,}/g, m => (new Set(m).size >= 10 ? '[blob]' : m)],
  [/\b\d{9,}\b/g, '[number]'],
];
export function redactLog(s: unknown, max = 300): string {
  let t = String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ');
  for (const [re, to] of RULES) t = t.replace(re, to as string);
  return t.slice(0, max);
}
