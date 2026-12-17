// اجرای واقعی و بدون دیتابیس: صفحهٔ tgju را می‌گیرد و فقط نتیجهٔ پارس را چاپ می‌کند (چیزی ذخیره نمی‌شود).
// استفاده:  npm run rate:check            (نشانی پیش‌فرض: دلار آزاد)
import {isAllowedTgjuUrl, parseTgjuDollarPage, TGJU_MAX_BYTES} from '../lib/rate/tgju';
const url = process.env.RATE_PROVIDER_URL || 'https://www.tgju.org/profile/price_dollar_rl';
async function main() {
  if (!isAllowedTgjuUrl(url)) { console.error('نشانی مجاز نیست:', url); process.exit(2); }
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 15_000);
  const res = await fetch(url, {headers: {accept: 'text/html', 'user-agent': 'ACMS-rate-fetcher/2.0'}, signal: ctl.signal, redirect: 'error', cache: 'no-store'}).finally(() => clearTimeout(to));
  console.log('HTTP', res.status, res.headers.get('content-type'));
  if (!res.ok) { console.error('پاسخ ناموفق (ممکن است سایت درخواست سرور را مسدود کرده باشد).'); process.exit(1); }
  const html = await res.text();
  console.log('حجم پاسخ:', html.length, 'بایت (سقف', TGJU_MAX_BYTES + ')');
  const r = parseTgjuDollarPage(html, new Date(), Number(process.env.RATE_PROVIDER_MAX_OBS_AGE_DAYS) || 4);
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}
main().catch(e => { console.error('خطا:', e?.name === 'AbortError' ? 'پایان مهلت ۱۵ ثانیه' : e?.message || e); process.exit(1); });
