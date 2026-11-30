import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { localizeOfficialFormAssets } from '../lib/official-forms/pdf-renderer';
import { OFFICIAL_FORMS } from '../lib/official-forms/registry';
import { renderFormHtml } from '../lib/official-forms/overlay-core';

test('مسیر تصویر فرم رسمی در PDF به فایل محلی تبدیل می‌شود، نه URL شبکه', () => {
  const html = '<img src="/official-forms/passport/p-1.png">';
  const result = localizeOfficialFormAssets(html, path.resolve('public'));
  assert.ok(result.includes('file:///'));
  assert.ok(result.includes('/public/official-forms/passport/p-1.png'));
  assert.ok(!result.includes('src="/official-forms/'));
});

test('مسیر خروج از پوشهٔ فرم‌ها برای PDF پذیرفته نمی‌شود', () => {
  const html = '<img src="/official-forms/../secret.png">';
  assert.throws(() => localizeOfficialFormAssets(html, path.resolve('public')), /مسیر تصویر فرم نامعتبر است/);
});

test('پس‌زمینهٔ تمام فرم‌های نقشه‌دار در بستهٔ اجرایی موجود است', () => {
  const publicDir = path.resolve('public');
  for (const [serviceCode, form] of Object.entries(OFFICIAL_FORMS)) {
    const html = renderFormHtml(form.spec, {}, { pages: form.spec.pages.map((_, i) => i) });
    const localized = localizeOfficialFormAssets(html, publicDir);
    assert.ok(!localized.includes('src="/official-forms/'), `${serviceCode}: مسیر محلی نشده`);
  }
});

test('فرآیند تولید PDF با مرورگر نصب‌شده قابل اجراست و خروجی PDF را اعتبارسنجی می‌کند', async t => {
  if (process.platform === 'win32') return t.skip('اجرای فایل اجرایی آزمایشی POSIX در ویندوز پشتیبانی نمی‌شود.');
  const fs = await import('node:fs/promises');
  const os = await import('node:os');
  const { renderOfficialFormPdf } = await import('../lib/official-forms/pdf-renderer');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'acms-fake-browser-'));
  const executable = path.join(dir, 'fake-chromium');
  const previous = process.env.ACMS_CHROMIUM_PATH;
  try {
    await fs.writeFile(executable, '#!/usr/bin/env node\nconst fs=require("node:fs");const a=process.argv.find(x=>x.startsWith("--print-to-pdf="));if(!a)process.exit(4);fs.writeFileSync(a.slice("--print-to-pdf=".length),"%PDF-1.4\\n%%EOF");\n', { mode: 0o700 });
    await fs.chmod(executable, 0o700);
    process.env.ACMS_CHROMIUM_PATH = executable;
    const pdf = await renderOfficialFormPdf('<!doctype html><html><head><meta charset="utf-8"><title>ACMS PDF test</title></head><body><h1>ACMS PDF test</h1><p>Validated server-side PDF rendering test.</p></body></html>');
    assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.ok(pdf.length > 8);
  } finally {
    if (previous === undefined) delete process.env.ACMS_CHROMIUM_PATH;
    else process.env.ACMS_CHROMIUM_PATH = previous;
    await fs.rm(dir, { recursive: true, force: true });
  }
});
