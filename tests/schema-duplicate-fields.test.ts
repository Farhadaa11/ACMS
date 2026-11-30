// نگهبان ساختاری: نام فیلد تکراری داخل یک model باعث خطای P1012 در prisma generate/validate می‌شود.
// تست‌های قبلی schema را فقط با grep بررسی می‌کردند و این خطا را نمی‌دیدند.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const FILES = ['prisma/schema.prisma', 'prisma/schema.postgres.prisma', 'prisma/schema.sqlite-source.prisma'];

export function duplicateFields(src: string): string[] {
  const out: string[] = [];
  const re = /^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm;
  for (const m of src.matchAll(re)) {
    const seen = new Set<string>();
    for (const raw of m[2].split('\n')) {
      const line = raw.replace(/\/\/.*$/, '').trim();
      if (!line || line.startsWith('@@') || line.startsWith('@')) continue;
      const name = line.split(/\s+/)[0];
      if (seen.has(name)) out.push(`${m[1]}.${name}`);
      seen.add(name);
    }
  }
  return out;
}

test('تشخیص‌دهنده: فیلد تکراری را پیدا می‌کند', () => {
  assert.deepEqual(duplicateFields('model A {\n  id String\n  x Int\n  x String\n}\n'), ['A.x']);
});

for (const f of FILES) {
  test(`schema بدون فیلد تکراری در model: ${f}`, () => {
    assert.deepEqual(duplicateFields(readFileSync(f, 'utf8')), []);
  });
}
