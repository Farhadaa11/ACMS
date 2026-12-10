import fs from 'node:fs';

const files = fs.readdirSync('reports/design').filter((f) => f.endsWith('.html'));
const out = [];
for (const f of files) {
  const s = fs.readFileSync(`reports/design/${f}`, 'utf8');
  const collapsed = s.replace(/\\u002F/g, '/').replace(/\\n/g, '\n').replace(/\\"/g, '"');
  const parts = collapsed.split(/(?<=[>}\n])/);
  const lines = parts
    .map((x) => x.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((x) => x && /[\u0600-\u06FF]/.test(x));
  out.push({ f, count: lines.length, lines });
  console.log(f, 'lines', lines.length);
}
fs.writeFileSync('reports/design-text.json', JSON.stringify(out, null, 1));
