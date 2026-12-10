import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';

const root = 'reports/design';
const outRoot = 'reports/design-unpacked';
fs.mkdirSync(outRoot, { recursive: true });

const tag = '<script type="__bundler/manifest">';

function unpack(file, depth, label) {
  const s = fs.readFileSync(file, 'utf8');
  const i = s.indexOf(tag);
  if (i < 0) return false;
  const j = s.indexOf('</script>', i);
  let json;
  try {
    json = JSON.parse(s.slice(i + tag.length, j).trim());
  } catch (e) {
    return false;
  }
  const dir = path.join(outRoot, label);
  fs.mkdirSync(dir, { recursive: true });
  for (const [k, e] of Object.entries(json)) {
    const buf = Buffer.from(e.data, 'base64');
    let raw;
    try {
      raw = e.compressed ? zlib.gunzipSync(buf) : buf;
    } catch {
      raw = buf;
    }
    const ext = e.mime.includes('html')
      ? 'html'
      : e.mime.includes('css')
        ? 'css'
        : e.mime.includes('javascript')
          ? 'js'
          : e.mime.includes('font')
            ? 'woff'
            : e.mime.includes('image')
              ? 'img'
              : 'bin';
    const name = `${k}.${ext}`;
    fs.writeFileSync(path.join(dir, name), raw);
    if (ext === 'html' && depth < 4) {
      const t = (raw.toString('utf8').match(/<title>([\s\S]*?)<\/title>/) || [])[1] || k;
      const safe = t.trim().replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 60);
      unpack(path.join(dir, name), depth + 1, `${label}__${safe}`);
    }
  }
  console.log(`unpacked ${label}: ${Object.keys(json).length} entries`);
  return true;
}

let n = 0;
for (const f of fs.readdirSync(root)) {
  if (!f.endsWith('.html')) continue;
  unpack(path.join(root, f), 0, `p${n++}`);
}
