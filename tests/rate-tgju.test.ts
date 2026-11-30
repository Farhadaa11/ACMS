import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseTgjuDollarPage, isAllowedTgjuUrl, htmlToText, jalaliAgeDays} from '../lib/rate/tgju';

// «اکنون» = شنبه ۳۰ آبان ۱۴۰۵ (۲۱ نوامبر ۲۰۲۶)، ساعت ۰۸:۳۰ به وقت تهران.
const NOW = new Date('2026-11-21T05:00:00Z');
const pad = (s: string) => s + '<p>' + 'متن تکمیلی صفحه '.repeat(40) + '</p>';
const PAGE = pad(`<html><body><h1>دلار</h1><div>نرخ فعلی:: <span>2,699,700</span> -</div>
<p>در حال حاضر قیمت هر دلار 2,699,700 ریال می باشد</p>
<table><tr><td>1405/08/28</td><td>2,662,450</td><td>2,659,700</td><td>2,709,800</td><td>2,699,700</td><td>1.37%</td><td>36400</td></tr>
<tr><td>1405/08/27</td><td>2,676,100</td><td>2,659,700</td><td>2,679,000</td><td>2,663,300</td><td>0.14%</td><td>3800</td></tr></table></body></html>`);

test('نرخ دلار از صفحهٔ نمونه: ریال → تومان و تاریخ ثبت', () => {
  const r = parseTgjuDollarPage(PAGE, NOW);
  assert.equal(r.ok, true);
  if (r.ok) { assert.equal(r.rial, 2_699_700); assert.equal(r.toman, 269_970); assert.equal(r.observed, '1405/08/28'); assert.equal(r.ageDays, 2); }
});

test('ارقام فارسی پذیرفته می‌شوند', () => {
  const p = PAGE.replaceAll('2,699,700', '۲٬۶۹۹٬۷۰۰');
  const r = parseTgjuDollarPage(p, NOW);
  assert.equal(r.ok && r.toman, 269_970);
});

test('چند نرخ متفاوت ⇒ مبهم و رد', () => {
  const r = parseTgjuDollarPage(PAGE.replace('<h1>دلار</h1>', '<h1>دلار</h1><p>قیمت هر دلار 2,500,000 ریال</p>'), NOW);
  assert.equal(r.ok, false);
});

test('نرخ قدیمی‌تر از حد مجاز رد می‌شود', () => {
  const r = parseTgjuDollarPage(PAGE, new Date('2026-12-10T05:00:00Z'));
  assert.equal(r.ok, false);
  assert.match((r as any).error, /روز قدمت/);
});

test('حد سن قابل تنظیم است', () => {
  assert.equal(parseTgjuDollarPage(PAGE, NOW, 1).ok, false);
  assert.equal(parseTgjuDollarPage(PAGE, NOW, 2).ok, true);
});

test('نبودن نرخ، نبودن تاریخ آرشیو، یا صفحهٔ کوتاه ⇒ خطا', () => {
  assert.equal(parseTgjuDollarPage(pad('<html>بدون نرخ</html>'), NOW).ok, false);
  assert.equal(parseTgjuDollarPage(PAGE.replace(/<table>[\s\S]*<\/table>/, ''), NOW).ok, false);
  assert.equal(parseTgjuDollarPage('<html></html>', NOW).ok, false);
});

test('ناسازگاری شدید با قیمت پایانی آرشیو ⇒ رد', () => {
  const r = parseTgjuDollarPage(PAGE.replaceAll('2,699,700 ریال', '5,000,000 ریال').replace('<span>2,699,700</span>', '<span>5,000,000</span>').replace('<td>2,699,700</td>', '<td>2,699,700</td>'), NOW);
  assert.equal(r.ok, false);
  assert.match((r as any).error, /ناسازگار/);
});

test('نرخ داخل script/style نادیده گرفته می‌شود', () => {
  const evil = PAGE.replace('<body>', '<body><script>var x="قیمت هر دلار 1,000 ریال"</script><style>.a{}</style>');
  const r = parseTgjuDollarPage(evil, NOW);
  assert.equal(r.ok && r.toman, 269_970);
  assert.ok(!htmlToText(evil).includes('1,000 ریال'));
});

test('فهرست مجاز نشانی: فقط https و فقط tgju.org/profile', () => {
  assert.equal(isAllowedTgjuUrl('https://www.tgju.org/profile/price_dollar_rl'), true);
  for (const bad of ['http://www.tgju.org/profile/price_dollar_rl', 'https://evil.com/profile/x', 'https://www.tgju.org.evil.com/profile/x',
    'https://user:pw@www.tgju.org/profile/x', 'https://www.tgju.org:8443/profile/x', 'https://www.tgju.org/news', 'https://169.254.169.254/profile/x', 'not a url'])
    assert.equal(isAllowedTgjuUrl(bad), false, bad);
});

test('تبدیل تاریخ جلالی با Asia/Tehran', () => {
  assert.equal(jalaliAgeDays(NOW, 1405, 8, 30), 0);
  assert.equal(jalaliAgeDays(NOW, 1405, 8, 28), 2);
  assert.equal(jalaliAgeDays(NOW, 1404, 1, 1), null);
});

test('wiring ایستا: سرویس نرخ‌گیر از فهرست مجاز و پارسر tgju استفاده می‌کند', () => {
  const s = readFileSync(new URL('../lib/rate/service.ts', import.meta.url), 'utf8');
  assert.match(s, /isAllowedTgjuUrl\(url\)/);
  assert.match(s, /parseTgjuDollarPage\(html/);
  assert.match(s, /redirect:'error'/);
  assert.match(s, /TGJU_MAX_BYTES/);
});
