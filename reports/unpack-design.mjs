import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';

const src = 'reports/design-extract.html';
const s = fs.readFileSync(src, 'utf8');
const startTag = '<script type="__bundler/manifest">';
const i = s.indexOf(startTag);
if (i < 0) throw new Error('no manifest');
const j = s.indexOf('</script>', i);
const json = JSON.parse(s.slice(i + startTag.length, j).trim());

const outDir = 'reports/design';
fs.mkdirSync(outDir, { recursive: true });

const manifest = [];
for (const [k, e] of Object.entries(json)) {
  const buf = Buffer.from(e.data, 'base64');
  const raw = e.compressed ? zlib.gunzipSync(buf) : buf;
  manifest.push({ id: k, mime: e.mime, size: raw.length });
  const ext = e.mime.includes('html') ? 'html' : e.mime.includes('css') ? 'css' : e.mime.includes('javascript') ? 'js' : 'bin';
  fs.writeFileSync(path.join(outDir, `${k}.${ext}`), raw);
}
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(manifest.map(m => `${m.id} ${m.mime} ${m.size}`).join('\n'));
