// دریافت فوری نرخ دلار از tgju و ذخیره در دیتابیس (بدون نیاز به ورود به پنل) + نمایش نرخ قابل استفاده.
// استفاده (سرور dev را متوقف کنید):  npx.cmd tsx scripts/rate-fetch-now.ts
import {loadAcmsEnv} from './env-bootstrap.mjs';
loadAcmsEnv();
async function main() {
  const {providerConfig, refreshRate, usableRate} = await import('../lib/rate/service');
  const c = providerConfig();
  console.log('پیکربندی:', JSON.stringify({configured: c.configured, format: c.format, url: c.url || '(خالی)', name: c.name}));
  if (!c.configured) {
    console.error('\nRATE_PROVIDER_URL / RATE_PROVIDER_FORMAT در .env نیست. اول: node scripts/dev-fix.mjs');
    process.exit(2);
  }
  const r = await refreshRate('MANUAL', 'cli', true);
  console.log('نتیجهٔ دریافت:', JSON.stringify(r));
  const u = await usableRate();
  console.log('نرخ قابل استفاده:', JSON.stringify(u));
  process.exit(r.ok && u.usable ? 0 : 1);
}
main().catch(e => { console.error('خطا:', e?.message || e); process.exit(1); });
