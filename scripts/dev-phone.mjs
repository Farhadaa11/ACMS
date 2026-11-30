// اجرای سرور توسعه (SQLite) به‌طوری‌که از گوشی در همان Wi-Fi قابل دسترس باشد.
// اجرا:  npm.cmd run dev:phone      ← بعد آدرس چاپ‌شده (http://IP:3000) را در مرورگر گوشی باز کنید.
import { networkInterfaces } from 'node:os';
import { spawnSync, spawn } from 'node:child_process';

const ips = Object.values(networkInterfaces()).flat()
  .filter((i) => i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
  .map((i) => i.address);
if (!ips.length) console.warn('IP شبکه پیدا نشد؛ مطمئن شوید به Wi-Fi/LAN وصل هستید.');

process.env.ACMS_DEV_ORIGINS = [...new Set([...(process.env.ACMS_DEV_ORIGINS || '').split(',').filter(Boolean), ...ips])].join(',');
const gen = spawnSync(process.execPath, ['scripts/generate-prisma.mjs', '--provider=sqlite'], { stdio: 'inherit', env: process.env });
if (gen.status !== 0) process.exit(gen.status ?? 1);

console.log('\n──────── آدرس برای گوشی (هم‌شبکه) ────────');
for (const ip of ips) console.log(`  http://${ip}:3000`);
console.log('نکته: دوربین (تأیید چهره) روی http غیر از localhost در مرورگر گوشی کار نمی‌کند؛ برای آن به HTTPS نیاز است (راهنما را ببینید).');
console.log('اگر باز نشد: Windows Firewall باید ورود به پورت 3000 را (شبکهٔ Private) اجازه دهد.\n');

const child = spawn(process.execPath, ['scripts/run-next.mjs', 'dev', '-H', '0.0.0.0'], { stdio: 'inherit', env: process.env });
child.on('exit', (code) => process.exit(code ?? 0));
