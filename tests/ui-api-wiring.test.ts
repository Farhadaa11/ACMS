// Stage 36 — STATIC UI↔API wiring guard (NOT a browser/E2E test).
// Every literal `fetch('/api/…')` / `api('/api/…')` call site in components/, app/ and lib/ must hit an existing
// route file that exports the HTTP method used. Catches buttons wired to a deleted/renamed endpoint or a missing handler.
// Limits: URLs built entirely from variables are not seen; a call is matched by its literal prefix (a trailing '/' or
// `${…}` is treated as one dynamic segment). Runtime behaviour (401/403/404, rendering) still needs a running app + DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '..');
function walk(dir: string, ok: (n: string) => boolean, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.next') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, ok, out); else if (ok(e.name)) out.push(p);
  }
  return out;
}

type Route = { rx: RegExp; segs: RegExp[]; methods: Set<string>; file: string };
const routes: Route[] = walk(path.join(root, 'app/api'), n => n === 'route.ts').map(p => {
  const rel = path.relative(root, path.dirname(p)).split(path.sep).join('/').replace(/^app/, '');
  const src = fs.readFileSync(p, 'utf8');
  const methods = new Set([...src.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b/g)].map(m => m[1]));
  const segRx = rel.split('/').map(s => (/^\[.+\]$/.test(s) ? '[^/]+' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  const rx = new RegExp('^' + segRx.join('/') + '$');
  return { rx, segs: segRx.map(x => new RegExp('^' + x + '$')), methods, file: rel };
});

type Call = { file: string; url: string; method: string; open: boolean };
// `open` = the literal ends where a variable is concatenated ('/api/a/'+id+'/b'), so only the prefix is known.
const hits = (c: Call, r: Route) => {
  if (!c.open) return r.rx.test(c.url);
  const u = c.url.split('/');
  return r.segs.length >= u.length && u.every((seg, i) => r.segs[i].test(seg));
};
function calls(): Call[] {
  const files = ['components', 'app', 'lib'].flatMap(d => walk(path.join(root, d), n => /\.(tsx?|mjs)$/.test(n)))
    .filter(f => !f.includes(`${path.sep}app${path.sep}api${path.sep}`));
  const out: Call[] = [];
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/(?:\bapi|\bfetch)\(\s*(['"`])(\/api\/(?:(?!\1)[^\n])*)\1(\s*\+)?/g)) {
      let url = m[2].replace(/(\/)\$\{[^}]*\}/g, '$1x').replace(/\$\{[^}]*\}/g, '').split('?')[0]; // `/api/a/${id}/b` → /api/a/x/b ; `/api/a${qs}` → /api/a
      const open = !!m[3] && url.endsWith('/'); // '/api/a/'+id…
      if (open) url += 'x';
      const ctx = s.slice(m.index!, m.index! + 320);
      const meth = /method\s*:\s*['"](GET|POST|PUT|PATCH|DELETE)['"]/.exec(ctx) || /\bapi\(\s*[^,]+,\s*['"](GET|POST|PUT|PATCH|DELETE)['"]/.exec(ctx);
      out.push({ file: path.relative(root, f).split(path.sep).join('/'), url, method: meth ? meth[1] : 'GET', open });
    }
  }
  return out;
}
const all = calls();

test('wiring scan actually finds the client call sites (guards against a silently-empty regex)', () => {
  assert.ok(all.length >= 100, `only ${all.length} call sites found`);
  assert.ok(routes.length >= 90, `only ${routes.length} routes found`);
});
test('every literal client call targets an existing API route', () => {
  const missing = all.filter(c => !routes.some(r => hits(c, r))).map(c => `${c.file} → ${c.url}`);
  assert.deepEqual([...new Set(missing)], []);
});
test('every literal client call uses an HTTP method the route exports', () => {
  const bad = all.filter(c => { const r = routes.filter(x => hits(c, x)); return r.length > 0 && !r.some(x => x.methods.has(c.method)); })
    .map(c => `${c.file} → ${c.method} ${c.url}`);
  assert.deepEqual([...new Set(bad)], []);
});
test('Stage 35 panels call the engine endpoints (workflow, assign, eligible, sla, publish)', () => {
  const panel = all.filter(c => c.file.endsWith('components/super/WorkflowSlaPanel.tsx') || c.file.endsWith('components/super/WorkflowDefForm.tsx')).map(c => c.url);
  for (const needle of ['/api/admin/sla/overdue', '/api/admin/sla/extend', '/api/admin/workflows']) {
    assert.ok(panel.some(u => u.startsWith(needle)), `panel does not call ${needle}`);
  }
});
