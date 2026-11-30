import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../lib/official-forms/forms-generated';
import type { FormSpec, Field } from '../lib/official-forms/overlay-core';
const forms = Object.entries(G).filter(([k]) => k.endsWith('_FORM')) as [string, FormSpec][];
const sig = (fs: Field[]) => fs.flatMap(f => f.kind === 'check' ? [`check:${f.key}=${f.is}`] : f.kind === 'table' ? [`table:${f.key}[${f.cols.map(c => c.key).join(',')}]`] : f.kind === 'label' ? [`label:${f.text}`] : [`${f.kind}:${f.key}`]).sort();
const lang = (s: FormSpec, pages: number[]) => sig(pages.flatMap(i => s.pages[i].fields));
test('۱۳ فرم رسمی نقشهٔ میدانی دارند و ۶ صفحه‌اند', () => { assert.equal(forms.length, 13); for (const [, s] of forms) assert.equal(s.pages.length, 6); });
test('کلیدهای دری، پشتو و انگلیسی هر فرم یکسان است', () => {
  for (const [k, s] of forms) { const fa = lang(s, [0, 1]), ps = lang(s, [2, 3]), en = lang(s, [4, 5]);
    assert.deepEqual(fa, en, `${k}: دری≠انگلیسی`); assert.deepEqual(ps, en, `${k}: پشتو≠انگلیسی`); }
});
test('کادر عکس ۴×۵ است و همهٔ فرم‌ها اقرار/امضا دارند', () => {
  for (const [k, s] of forms) { const all = s.pages.flatMap(p => p.fields);
    for (const f of all) if (f.kind === 'image' && f.key === 'photo') assert.ok(Math.abs(f.w / f.h - 0.8) < 0.01, `${k} photo ratio`);
    assert.ok(all.some(f => f.kind === 'image' && f.key === 'signature'), `${k}: بدون کادر امضا`);
    assert.ok(all.some(f => f.kind === 'text' && f.key === 'declName'), `${k}: بدون نام اقرارکننده`); }
});
test('مختصات داخل صفحهٔ A4 و بدون فیلد تکراری در یک صفحه', () => {
  for (const [k, s] of forms) s.pages.forEach((p, i) => { const seen = new Set<string>();
    for (const f of p.fields) { const id = f.kind === 'check' ? `${f.key}=${f.is}` : f.kind === 'label' ? `label:${f.text}` : `${f.kind}:${f.key}`; assert.ok(!seen.has(id), `${k} p${i + 1} تکراری ${id}`); seen.add(id);
      if (f.kind === 'text') { assert.ok(f.x1 >= 0 && f.x2 <= 596 && f.x1 < f.x2 && f.y > 0 && f.y < 843, `${k} p${i + 1} ${f.key}`); } } });
});
