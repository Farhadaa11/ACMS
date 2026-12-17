// Verifies the three welcome-intro audio files exist and are plausible. Exit code 1 when any is missing.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public', 'audio');
let bad = 0;
for (const f of ['welcome-fa.mp3', 'welcome-ps.mp3', 'welcome-en.mp3']) {
  const p = path.join(dir, f);
  if (!fs.existsSync(p)) { console.log(`MISSING  ${f}  (intro will run text-only)`); bad++; continue; }
  const size = fs.statSync(p).size;
  if (size < 5_000) { console.log(`SUSPECT  ${f}  (${size} bytes)`); bad++; continue; }
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p], { encoding: 'utf8' });
  const d = r.status === 0 ? parseFloat(r.stdout) : NaN;
  console.log(`OK       ${f}  ${(size / 1024).toFixed(0)} KB` + (isFinite(d) ? `  ${d.toFixed(1)} s` : '  (ffprobe unavailable)'));
}
console.log('Reminder: voice must be a mature MALE voice; a native speaker should review Dari/Pashto pronunciation.');
process.exit(bad ? 1 : 0);
