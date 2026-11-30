import test from 'node:test'; import assert from 'node:assert/strict';
import { renderFormHtml } from '../lib/official-forms/overlay-core';
import { INHERITANCE_FORM, INHERITANCE_PAGES } from '../lib/official-forms/inheritance';
const heirs = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `وارث ${i + 1}`, relation: 'فرزند', gender: 'پسر', age: String(10 + i), idNo: `1400-${i}` }));
test('ورثه و شاهدان در ظرفیت فرم درج می‌شوند و پیوست ندارند', () => {
  const html = renderFormHtml(INHERITANCE_FORM, { deceasedName: 'احمد' }, { pages: [...INHERITANCE_PAGES.dari], rows: { heirs: heirs(6), witnesses: [{ name: 'شاهد ۱' }, { name: 'شاهد ۲' }] } });
  for (let i = 1; i <= 6; i++) assert.ok(html.includes(`وارث ${i}<`)); assert.ok(html.includes('شاهد ۲<')); assert.ok(!html.includes('class="pg att"'));
});
test('ردیف‌های مازاد در صفحهٔ پیوست می‌آیند و هیچ ردیفی حذف نمی‌شود', () => {
  const html = renderFormHtml(INHERITANCE_FORM, { fileNo: 'F-1' }, { pages: [0], rows: { heirs: heirs(9) } });
  assert.equal((html.match(/class="pg att"/g) || []).length, 1);
  for (let i = 7; i <= 9; i++) assert.ok(html.includes(`<td>وارث ${i}</td>`)); assert.ok(!html.includes('<td>وارث 6</td>')); assert.ok(html.includes('F-1'));
});
test('داده‌ی خالی چیزی نمی‌سازد و XSS escape می‌شود', () => {
  assert.ok(!renderFormHtml(INHERITANCE_FORM, {}, { pages: [0] }).includes('class="tx"'));
  const h = renderFormHtml(INHERITANCE_FORM, {}, { pages: [0], rows: { heirs: [{ name: '<img src=x onerror=1>' }] } });
  assert.ok(!h.includes('<img src=x') && h.includes('&lt;img'));
});
test('ستون‌ها داخل شبکهٔ جدول و بدون هم‌پوشانی‌اند', () => {
  for (const pg of INHERITANCE_FORM.pages) for (const f of pg.fields) if (f.kind === 'table') {
    const cols = [...f.cols].sort((a, b) => a.x1 - b.x1);
    for (let i = 1; i < cols.length; i++) assert.ok(cols[i].x1 >= cols[i - 1].x2 - 0.01);
    assert.ok(f.top + f.rows * f.rowH <= 842);
  }
});
test('پشتو نقشه ندارد و انگلیسی نگاشت جدا دارد', () => {
  assert.equal(INHERITANCE_FORM.pages[2].fields.length + INHERITANCE_FORM.pages[3].fields.length, 0);
  assert.ok(INHERITANCE_FORM.pages[4].fields.length > 20);
});
test('متن چندخطی طولانی کوچک می‌شود تا در کادر جا شود و بریده نمی‌شود', () => {
  const long = 'ترکه '.repeat(120);
  const h = renderFormHtml(INHERITANCE_FORM, { estate: long }, { pages: [0] });
  const size = Number(/class="tx ml"[^>]*font-size:([\d.]+)pt/.exec(h)![1]);
  assert.ok(size < 9 && size >= 5); assert.ok(h.includes(long.trim()));
});
