// ارائه‌دهندهٔ نرخ دلار آزاد از صفحهٔ عمومی tgju.org — منطق خالص و قابل تست (بدون شبکه و بدون دیتابیس).
// نرخ در صفحه «ریال» است؛ سامانه «تومان» نگه می‌دارد (÷۱۰). هر ابهام یا ناسازگاری ⇒ خطا (هیچ نرخی ذخیره نمی‌شود).
import {toNumber} from './parse';

export const TGJU_ALLOWED_HOSTS = ['www.tgju.org', 'tgju.org'] as const;
export const TGJU_MAX_BYTES = 3_000_000; // سقف حجم پاسخ

/** نشانی فقط https، فقط میزبان tgju.org، فقط مسیر /profile/... و بدون credential/پورت دلخواه. */
export function isAllowedTgjuUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && (TGJU_ALLOWED_HOSTS as readonly string[]).includes(u.hostname)
      && u.port === '' && !u.username && !u.password && u.pathname.startsWith('/profile/');
  } catch { return false; }
}

/** حذف تگ‌ها/اسکریپت/استایل و تبدیل ساده‌ی entityها به متن خام. */
export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[\u200c\u200f\u200e]/g, '').replace(/\s+/g, ' ').trim();
}

const NUM = '([0-9۰-۹٠-٩][0-9۰-۹٠-٩,٬]*)';

/** سن تاریخ جلالی (به روز) نسبت به «اکنون» در منطقهٔ Asia/Tehran؛ null اگر در بازهٔ جستجو نباشد. */
export function jalaliAgeDays(now: Date, jy: number, jm: number, jd: number, searchDays = 40): number | null {
  const f = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {timeZone: 'Asia/Tehran', year: 'numeric', month: 'numeric', day: 'numeric'});
  for (let k = -1; k <= searchDays; k++) {
    const p = Object.fromEntries(f.formatToParts(new Date(now.getTime() - k * 86_400_000)).map(x => [x.type, x.value]));
    if (Number(p.year) === jy && Number(p.month) === jm && Number(p.day) === jd) return k;
  }
  return null;
}

export type TgjuOk = {ok: true; rial: number; toman: number; observed: string; ageDays: number};
export type TgjuErr = {ok: false; error: string};

export function parseTgjuDollarPage(html: string, now: Date, maxAgeDays = 4): TgjuOk | TgjuErr {
  if (typeof html !== 'string' || html.length < 500) return {ok: false, error: 'پاسخ tgju خالی یا ناقص است.'};
  const text = htmlToText(html);

  // ۱) نرخ فعلی: همهٔ نمونه‌ها باید یک مقدار واحد باشند، وگرنه مبهم است.
  const vals = new Set<number>();
  for (const re of [new RegExp('قیمت هر دلار\\s*' + NUM + '\\s*ریال', 'g'), new RegExp('نرخ فعلی\\s*:*\\s*' + NUM, 'g')]) {
    for (const m of text.matchAll(re)) { const n = toNumber(m[1]); if (Number.isFinite(n) && n > 0) vals.add(n); }
  }
  if (vals.size === 0) return {ok: false, error: 'نرخ دلار در صفحهٔ tgju پیدا نشد (ساختار صفحه ممکن است تغییر کرده باشد).'};
  if (vals.size > 1) return {ok: false, error: 'چند نرخ متفاوت در صفحه پیدا شد؛ مبهم است و رد شد.'};
  const rial = [...vals][0];
  if (!Number.isSafeInteger(rial)) return {ok: false, error: 'نرخ دریافتی عدد صحیح معتبر نیست.'};
  const toman = Math.round(rial / 10);
  if (!Number.isSafeInteger(toman) || toman <= 0) return {ok: false, error: 'نرخ پس از تبدیل ریال به تومان نامعتبر است.'};

  // ۲) تاریخ آخرین ثبت: اولین ردیف آرشیو «تاریخ بازگشایی کمترین بیشترین پایانی».
  const row = text.match(new RegExp('(1[34]\\d\\d)/(\\d{2})/(\\d{2})\\s+' + NUM + '\\s+' + NUM + '\\s+' + NUM + '\\s+' + NUM));
  if (!row) return {ok: false, error: 'تاریخ آخرین ثبت نرخ در آرشیو صفحه پیدا نشد؛ تازگی نرخ قابل اثبات نیست.'};
  const [jy, jm, jd] = [Number(row[1]), Number(row[2]), Number(row[3])];
  const close = toNumber(row[7]);
  const age = jalaliAgeDays(now, jy, jm, jd);
  if (age === null) return {ok: false, error: 'تاریخ آخرین ثبت نرخ نامعتبر یا بسیار قدیمی است.'};
  if (age < 0) return {ok: false, error: 'تاریخ آخرین ثبت نرخ در آینده است؛ نامعتبر.'};
  if (age > maxAgeDays) return {ok: false, error: `آخرین نرخ ثبت‌شده در tgju ${age} روز قدمت دارد (حد مجاز ${maxAgeDays} روز).`};

  // ۳) هم‌خوانی با قیمت پایانی آرشیو (در طول روز ممکن است فرق کند، ولی نه بیش از ۱۵٪).
  if (Number.isFinite(close) && close > 0 && Math.abs(rial - close) / close > 0.15) return {ok: false, error: 'نرخ فعلی با قیمت پایانی آرشیو ناسازگار است؛ رد شد.'};

  return {ok: true, rial, toman, observed: `${jy}/${row[2]}/${row[3]}`, ageDays: age};
}
