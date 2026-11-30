// ابزار توسعه (ویندوز/PowerShell): کلیدهای .env را درست می‌سازد و شمارندهٔ rate limit را پاک می‌کند.
// اجرا: node scripts/dev-fix.mjs        (سرور dev را قبلش متوقف کنید)
import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';

const envPath = '.env';
if (!existsSync(envPath)) {
  if (!existsSync('.env.example')) { console.error('.env و .env.example پیدا نشد؛ داخل پوشهٔ acms اجرا کنید.'); process.exit(1); }
  copyFileSync('.env.example', envPath);
}
let text = readFileSync(envPath, 'utf8').replace(/^\uFEFF/, ''); // حذف BOM که Set-Content -Encoding UTF8 اضافه می‌کند
const valueOf = (k) => (text.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1] ?? '').trim().replace(/^["']|["']$/g, '');
const setKey = (k, v) => {
  const line = `${k}="${v}"`;
  text = new RegExp(`^${k}=.*$`, 'm').test(text) ? text.replace(new RegExp(`^${k}=.*$`, 'm'), () => line) : text.replace(/\s*$/, '\n') + line + '\n';
};
for (const k of ['ID_ENC_KEY', 'ID_HASH_KEY']) {
  if (Buffer.byteLength(valueOf(k), 'utf8') < 32) { setKey(k, randomBytes(48).toString('base64')); console.log(`${k}: کلید جدید ساخته شد`); }
  else console.log(`${k}: معتبر است (${valueOf(k).length} کاراکتر)`);
}
// نرخ دلار آنلاین از tgju (فقط اگر قبلاً پیکربندی نشده باشد)
if (!valueOf('RATE_PROVIDER_URL')) {
  setKey('RATE_PROVIDER_FORMAT', 'tgju-html');
  setKey('RATE_PROVIDER_URL', 'https://www.tgju.org/profile/price_dollar_rl');
  setKey('RATE_PROVIDER_NAME', 'tgju');
  setKey('RATE_PROVIDER_MAX_OBS_AGE_DAYS', '4');
  console.log('نرخ دلار: منبع tgju تنظیم شد');
}
if (!valueOf('DATABASE_URL')) setKey('DATABASE_URL', 'file:./dev.db');
if (!valueOf('ACMS_DB_PROVIDER')) setKey('ACMS_DB_PROVIDER', 'sqlite');
writeFileSync(envPath, text, 'utf8'); // بدون BOM
console.log('.env به‌روزرسانی شد.');

try {
  const { PrismaClient } = createRequire(import.meta.url)('@prisma/client');
  const p = new PrismaClient();
  const r = await p.rateBucket.deleteMany({});
  console.log(`rate limit: ${r.count} شمارنده پاک شد.`);
  await p.$disconnect();
} catch (e) { console.warn('پاک‌کردن rate limit ناموفق (بعد از npm run db:push دوباره اجرا کنید):', e.message); }
console.log('\nبرای اجرا با SQLite محلی: npm.cmd run db:push  و سپس  npm.cmd run dev:sqlite  (دستور npm run dev برای PostgreSQL است).');
