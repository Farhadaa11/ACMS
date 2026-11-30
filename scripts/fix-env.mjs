// تعمیر .env خراب‌شده: در PowerShell اگر "`n" بدون backtick تایپ شود، حرف n به‌جای خط جدید می‌نشیند و دو خط به هم می‌چسبند.
// اجرا (سرور را متوقف کنید):  node scripts/fix-env.mjs
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
const path = '.env';
if (!existsSync(path)) { console.error('.env پیدا نشد؛ داخل پوشهٔ acms اجرا کنید.'); process.exit(1); }
const before = readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
let after = before
  .replace(/(["'])n(?=[A-Z][A-Z0-9_]*=)/g, '$1\n')   // ..."nNAME=  →  "\nNAME=
  .replace(/(["'])n[ \t]*$/g, '$1\n')                // ..."n  (آخر فایل)
  .replace(/\r\n/g, '\n')
  .replace(/\n*$/, '\n');
// کلید تکراری: همان‌طور که Next/dotenv عمل می‌کند آخرین مقدار معتبر است؛ خطوط تکراریِ قدیمی‌تر حذف می‌شوند.
const lines = after0Split(after);
function after0Split(t) { return t.split('\n'); }
const lastIdx = new Map();
lines.forEach((l, i) => { const m = l.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/); if (m) lastIdx.set(m[1], i); });
const dupes = [];
const kept = lines.filter((l, i) => { const m = l.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/); if (m && lastIdx.get(m[1]) !== i) { dupes.push(m[1]); return false; } return true; });
after = kept.join('\n');
if (dupes.length) console.log('کلید تکراری حذف شد (آخرین مقدار نگه داشته شد):', [...new Set(dupes)].join(', '));
if (after === before) { console.log('.env سالم است؛ تغییری لازم نبود.'); }
else { copyFileSync(path, '.env.bak'); writeFileSync(path, after, 'utf8'); console.log('.env تعمیر شد (نسخهٔ قبلی: .env.bak).'); }
const mask = (l) => l.replace(/\r/g, '').replace(/^(\w*(?:KEY|SECRET|PASSWORD)\w*=\s*"?)(.{4}).*$/i, '$1$2…(پنهان)');
for (const l of after.split('\n')) if (/^(ID_ENC_KEY|ID_HASH_KEY|RATE_PROVIDER_\w+|DATABASE_URL|ACMS_DB_PROVIDER)=/.test(l)) console.log(mask(l));
