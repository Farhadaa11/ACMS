import test from 'node:test'; import assert from 'node:assert/strict';
import { sniffImage, validatePhotoFile, defaultCrop, validateCrop, cropToPixels, photoSelectionValid, renderCroppedPhoto, PhotoError, PHOTO_ASPECT, PHOTO_OUT_PX } from '../lib/official-forms/photo-core';
import { validateStrokes, strokesToSvg, svgToDataUri, safeSignatureDataUri, buildSignatureRecord, signatureState, formFingerprint, SignatureError } from '../lib/official-forms/signature-core';
import { caseGate } from '../lib/official-forms/case-gate-core';
import { OFFICIAL_FORMS, officialFormFor, photoBoxes } from '../lib/official-forms/registry';
import { evaluateOfficial, officialBlockers, officialFingerprintContext, sanitizeRows, RESERVED } from '../lib/official-forms/state-core';
import { mapApplicantToForm } from '../lib/official-forms/data-map';
import { renderFormHtml } from '../lib/official-forms/overlay-core';
import { PASSPORT_FORM } from '../lib/official-forms/passport';
import { renderInvoiceSheet } from '../lib/service-form-core';
import { selectedPhotoChargeCount } from '../lib/official-forms/invoice-photo';

// ---- ساخت PNG/JPEG حداقلی برای آزمون سرصفحه ----
const png = (w: number, h: number) => { const b = Buffer.alloc(33); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b); b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return new Uint8Array(b); };
const jpg = (w: number, h: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);

test('عکس: نوع و ابعاد از بایت‌های واقعی؛ فایل غیرمجاز/خالی/کوچک رد می‌شود', () => {
  assert.deepEqual(sniffImage(png(800, 1000)), { mime: 'image/png', width: 800, height: 1000 });
  assert.deepEqual(sniffImage(jpg(640, 800)), { mime: 'image/jpeg', width: 640, height: 800 });
  assert.throws(() => sniffImage(new TextEncoder().encode('%PDF-1.4 hello world, not an image at all....')), PhotoError);
  assert.throws(() => validatePhotoFile(new Uint8Array()), /خالی/);
  assert.throws(() => validatePhotoFile(png(100, 100)), (e: any) => e.code === 'TOO_SMALL');
  assert.equal(validatePhotoFile(png(800, 1000)).width, 800);
  assert.throws(() => validatePhotoFile(new Uint8Array(5 * 1024 * 1024 + 1).fill(0)), (e: any) => e.code === 'TOO_BIG');
});
test('برش: پیش‌فرض ۴:۵ در مرکز، بدون کشیدگی، برای عکس افقی و عمودی', () => {
  for (const img of [{ width: 2000, height: 1000 }, { width: 800, height: 2000 }, { width: 800, height: 1000 }]) {
    const c = defaultCrop(img), px = cropToPixels(c, img);
    assert.ok(Math.abs(px.width / px.height - PHOTO_ASPECT) < 0.01, JSON.stringify([img, px]));
    assert.ok(px.left >= 0 && px.top >= 0 && px.left + px.width <= img.width && px.top + px.height <= img.height);
  }
});
test('برش کاربر: خارج از تصویر، نسبت اشتباه، خیلی کوچک و NaN رد می‌شود؛ برش درست پذیرفته می‌شود', () => {
  const img = { width: 1000, height: 1250 };
  assert.deepEqual(validateCrop({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 }, img), { x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  assert.throws(() => validateCrop({ x: 0.5, y: 0, w: 0.8, h: 0.8 }, img), (e: any) => e.code === 'CROP_OUT');
  assert.throws(() => validateCrop({ x: 0, y: 0, w: 1, h: 0.5 }, img), (e: any) => e.code === 'CROP_ASPECT');
  assert.throws(() => validateCrop({ x: 0, y: 0, w: 0.1, h: 0.08 }, img), (e: any) => e.code === 'CROP_SMALL');
  assert.throws(() => validateCrop({ x: NaN, y: 0, w: 1, h: 1 }, img), (e: any) => e.code === 'BAD_CROP');
});
test('رندر برش با sharp تزریق‌شده: اندازهٔ خروجی ۴×۵ و خطای دیکدر پنهان نمی‌شود', async () => {
  let ext: any = null, rs: any = null;
  const fake = () => Promise.resolve((_b: any) => { const o: any = { rotate: () => o, extract: (r: any) => { ext = r; return o; }, resize: (r: any) => { rs = r; return o; }, jpeg: () => o, toBuffer: async () => ({ data: Buffer.from('x'), info: { width: PHOTO_OUT_PX.w, height: PHOTO_OUT_PX.h } }) }; return o; });
  const r = await renderCroppedPhoto(png(1000, 1250), null, fake);
  assert.equal(r.width, 472); assert.equal(r.height, 591); assert.equal(rs.fit, 'fill'); assert.ok(ext.width / ext.height > 0.79 && ext.width / ext.height < 0.81);
  const bad = () => Promise.resolve(() => { const o: any = { rotate: () => o, extract: () => o, resize: () => o, jpeg: () => o, toBuffer: async () => ({ data: Buffer.alloc(0), info: {} }) }; return o; });
  await assert.rejects(renderCroppedPhoto(png(1000, 1250), null, bad), (e: any) => e.code === 'DECODE_FAIL');
});
test('انتخاب عکس فقط برای همان نسخه/هش معتبر است؛ جایگزینی یا رد شدن ⇒ باطل', () => {
  const sel = { documentId: 'd1', version: 1, sha256: 'aa', crop: { x: 0, y: 0, w: 1, h: 1 }, confirmedAt: 't' };
  assert.equal(photoSelectionValid(sel, { id: 'd1', version: 1, sha256: 'aa', status: 'PENDING' }), true);
  assert.equal(photoSelectionValid(sel, { id: 'd2', version: 2, sha256: 'bb' }), false);
  assert.equal(photoSelectionValid(sel, { id: 'd1', version: 1, sha256: 'zz' }), false);
  assert.equal(photoSelectionValid(sel, { id: 'd1', version: 1, sha256: 'aa', status: 'REJECTED' }), false);
  assert.equal(photoSelectionValid(sel, { id: 'd1', version: 1, sha256: 'aa', scan: 'INFECTED' }), false);
  assert.equal(photoSelectionValid(sel, { id: 'd1', version: 1, sha256: 'aa', scan: 'ERROR' }), false);
  const oldEnv = process.env.NODE_ENV;
  try { process.env.NODE_ENV = 'production';
    assert.equal(photoSelectionValid(sel, { id: 'd1', version: 1, sha256: 'aa', scan: 'NOT_SCANNED' }), false);
    assert.equal(photoSelectionValid(sel, { id: 'd1', version: 1, sha256: 'aa', scan: 'CLEAN' }), true);
  } finally { if (oldEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oldEnv; }
  assert.equal(photoSelectionValid(null, { id: 'd1', version: 1 }), false);
});
test('کادر عکس هر فرم نقشه‌دار نسبت ۴:۵ دارد', () => {
  for (const def of Object.values(OFFICIAL_FORMS)) for (const b of photoBoxes(def)) assert.ok(Math.abs(b.ratio - 0.8) < 0.01, `${def.formCode} ${JSON.stringify(b)}`);
  assert.ok(photoBoxes(OFFICIAL_FORMS.PASSPORT).length >= 2);
});

// ---- امضا ----
const line = (n = 30): [number, number][] => Array.from({ length: n }, (_, i) => [10 + i * 10, 40 + Math.sin(i) * 30] as [number, number]);
test('امضا: خالی/کوتاه/خیلی کوچک/نامعتبر رد؛ امضای درست قبول', () => {
  assert.throws(() => validateStrokes([]), (e: any) => e.code === 'EMPTY');
  assert.throws(() => validateStrokes([[[5, 5], [6, 6]]]), (e: any) => e.code === 'TOO_SHORT');
  assert.throws(() => validateStrokes([Array.from({ length: 20 }, () => [5, 5] as [number, number])]), (e: any) => e.code === 'TOO_SMALL');
  assert.throws(() => validateStrokes([[[NaN, 1], [2, 2]]]), SignatureError);
  assert.throws(() => validateStrokes('x' as any), SignatureError);
  assert.equal(validateStrokes([line()]).length, 1);
});
test('SVG امضا فقط ساخت سامانه است؛ هر SVG دستکاری‌شده/اسکریپت‌دار رد می‌شود', () => {
  const uri = svgToDataUri(strokesToSvg(validateStrokes([line()])));
  assert.equal(safeSignatureDataUri(uri), uri);
  const evil = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64');
  assert.equal(safeSignatureDataUri(evil), null);
  const evil2 = 'data:image/svg+xml;base64,' + Buffer.from(strokesToSvg([line()]).replace('<path', '<image href="http://x"/><path')).toString('base64');
  assert.equal(safeSignatureDataUri(evil2), null);
  assert.equal(safeSignatureDataUri('data:text/html;base64,AAAA'), null);
  // تک‌نقطه‌ای هم مسیر امن می‌سازد
  assert.ok(strokesToSvg([[[10, 10]]]).includes('M10 10L10.1 10'));
});
test('امضا: فقط مالک پرونده، فقط با تأیید؛ تغییر اطلاعات ⇒ STALE؛ پرونده دیگر ⇒ MISSING', () => {
  const fp = formFingerprint({ requestId: 'r1', serviceCode: 'PASSPORT', applicantName: 'احمد', values: { a: '1' } });
  assert.throws(() => buildSignatureRecord({ requestId: 'r1', requestOwnerId: 'u1', signerUserId: 'u2', strokes: [line()], confirm: true, fingerprint: fp }), (e: any) => e.code === 'NOT_OWNER');
  assert.throws(() => buildSignatureRecord({ requestId: 'r1', requestOwnerId: null, signerUserId: 'u1', strokes: [line()], confirm: true, fingerprint: fp }), (e: any) => e.code === 'NOT_OWNER');
  assert.throws(() => buildSignatureRecord({ requestId: 'r1', requestOwnerId: 'u1', signerUserId: 'u1', strokes: [line()], confirm: false, fingerprint: fp }), (e: any) => e.code === 'NOT_CONFIRMED');
  assert.throws(() => buildSignatureRecord({ requestId: 'r1', requestOwnerId: 'u1', signerUserId: 'u1', strokes: [], confirm: true, fingerprint: fp }), (e: any) => e.code === 'EMPTY');
  const rec = buildSignatureRecord({ requestId: 'r1', requestOwnerId: 'u1', signerUserId: 'u1', strokes: [line()], confirm: true, fingerprint: fp, now: new Date('2026-01-01T00:00:00Z') });
  assert.equal(rec.signedAt, '2026-01-01T00:00:00.000Z');
  assert.equal(signatureState(rec, { requestId: 'r1', fingerprint: fp }), 'VALID');
  const fp2 = formFingerprint({ requestId: 'r1', serviceCode: 'PASSPORT', applicantName: 'احمد', values: { a: '2' } });
  assert.equal(signatureState(rec, { requestId: 'r1', fingerprint: fp2 }), 'STALE');
  assert.equal(signatureState(rec, { requestId: 'r2', fingerprint: fp }), 'MISSING');
  assert.equal(signatureState(null, { requestId: 'r1', fingerprint: fp }), 'MISSING');
});
test('اثرانگشت: کلیدهای رزرو «__» و ترتیب کلیدها اثر ندارند؛ تغییر ردیف‌ها اثر دارد', () => {
  const a = formFingerprint({ requestId: 'r', serviceCode: 'S', applicantName: 'n', values: { a: '1', b: '2', __sig: 'x' } });
  assert.equal(a, formFingerprint({ requestId: 'r', serviceCode: 'S', applicantName: 'n', values: { __photo: 'y', b: '2', a: '1' } }));
  assert.notEqual(a, formFingerprint({ requestId: 'r', serviceCode: 'S', applicantName: 'n', values: { a: '1', b: '2' }, rows: { heirs: [{ name: 'x' }] } }));
});

test('اثر انگشت امضا عکس انتخاب‌شده و برش آن را هم پوشش می‌دهد', () => {
  const base = { requestId: 'r', serviceCode: 'PASSPORT', applicantName: 'n', values: { a: '1' } };
  const a = formFingerprint({ ...base, photo: { documentId: 'p1', version: 1, sha256: 'hash', crop: { x: 0, y: 0, w: 0.8, h: 1 } } });
  const b = formFingerprint({ ...base, photo: { documentId: 'p1', version: 1, sha256: 'hash', crop: { x: 0.1, y: 0, w: 0.8, h: 1 } } });
  assert.notEqual(a, b);
});

// ---- ردیف‌ها و حالت پرونده ----
test('ردیف‌ها: فقط ستون‌های مجاز، سقف ردیف/طول سلول؛ ردیف خالی حذف و دادهٔ ناشناس رد', () => {
  const allowed = { heirs: ['name', 'age'] };
  assert.deepEqual(sanitizeRows({ heirs: [{ name: ' علی ', age: '5', evil: 'x' }, {}] }, allowed), { heirs: [{ name: 'علی', age: '5' }] });
  assert.throws(() => sanitizeRows({ other: [] }, allowed), /ROWS_UNKNOWN_TABLE/);
  assert.throws(() => sanitizeRows({ heirs: Array.from({ length: 51 }, () => ({ name: 'a' })) }, allowed), /ROWS_TOO_MANY/);
  assert.throws(() => sanitizeRows({ heirs: [{ name: 'a'.repeat(121) }] }, allowed), /ROWS_CELL_LONG/);
});
const rec = (fp: string, uid = 'u1', rid = 'r1') => buildSignatureRecord({ requestId: rid, requestOwnerId: uid, signerUserId: uid, strokes: [line()], confirm: true, fingerprint: fp });
function pass(code: string) {
  const base = { serviceCode: code, requestId: 'r1', applicantName: 'احمد', docs: [{ id: 'p1', category: 'PHOTO', status: 'APPROVED', version: 1, sha256: 'aa' }] };
  const fd: any = { a: '1', [RESERVED.photo]: { documentId: 'p1', version: 1, sha256: 'aa', crop: { x: 0, y: 0, w: 1, h: 1 }, confirmedAt: 't' } };
  const beforeSign = evaluateOfficial({ ...base, formDataJson: JSON.stringify(fd) });
  fd[RESERVED.sig] = rec(beforeSign.fingerprint);
  const e1 = evaluateOfficial({ ...base, formDataJson: JSON.stringify(fd) });
  fd[RESERVED.form] = { fingerprint: e1.fingerprint, generatedAt: 't', documentId: 'pdf1', language: 'dari', sha256: 'pdfhash' };
  return { base: { ...base, docs: [...base.docs, { id: 'pdf1', category: 'SIGNED_FORM', status: 'PENDING', version: 1, sha256: 'pdfhash', scan: 'CLEAN' }] }, fd };
}
test('خدمت بدون فرم رسمی نقشه‌دار مانعی ندارد؛ خدمت دارای فرم بدون عکس/امضا/فرم مسدود است', () => {
  assert.deepEqual(officialBlockers({ serviceCode: 'VISA', requestId: 'r', applicantName: 'n', formDataJson: '{}', docs: [] }).sort(), ['FORM_NOT_GENERATED', 'SIGNATURE_MISSING']); // فرم آنلاین عمومی برای همهٔ خدمات
  assert.deepEqual(officialBlockers({ serviceCode: 'PASSPORT', requestId: 'r', applicantName: 'n', formDataJson: '{}', docs: [] }).sort(), ['FORM_NOT_GENERATED', 'PHOTO_MISSING', 'SIGNATURE_MISSING']);
  // وراثت‌نامه عکس لازم ندارد
  assert.ok(!officialBlockers({ serviceCode: 'INHERITANCE', requestId: 'r', applicantName: 'n', formDataJson: '{}', docs: [] }).includes('PHOTO_MISSING'));
});
test('پروندهٔ کامل عبور می‌کند؛ تغییر اطلاعات/ردیف، جایگزینی عکس یا رد عکس آن را مسدود می‌کند', () => {
  const { base, fd } = pass('PASSPORT');
  assert.deepEqual(officialBlockers({ ...base, formDataJson: JSON.stringify(fd) }), []);
  assert.deepEqual(officialBlockers({ ...base, formDataJson: JSON.stringify({ ...fd, a: 'changed' }) }).sort(), ['FORM_NOT_GENERATED', 'SIGNATURE_STALE']);
  assert.ok(officialBlockers({ ...base, formDataJson: JSON.stringify({ ...fd, [RESERVED.rows]: { heirs: [{ name: 'x' }] } }) }).includes('SIGNATURE_STALE'));
  assert.ok(officialBlockers({ ...base, formDataJson: JSON.stringify({ ...fd, [RESERVED.photo]: { ...fd[RESERVED.photo], crop: { x: 0.1, y: 0, w: 0.8, h: 1 } } }) }).includes('SIGNATURE_STALE')); 
  assert.ok(officialBlockers({ ...base, docs: [{ id: 'p2', category: 'PHOTO', status: 'PENDING', version: 2, sha256: 'bb' }], formDataJson: JSON.stringify(fd) }).includes('PHOTO_MISSING'));
  assert.ok(officialBlockers({ ...base, docs: [{ id: 'p1', category: 'PHOTO', status: 'REJECTED', version: 1, sha256: 'aa' }], formDataJson: JSON.stringify(fd) }).includes('PHOTO_MISSING'));
  assert.ok(officialBlockers({ ...base, docs: [{ id: 'p1', category: 'PHOTO', status: 'APPROVED', version: 1, sha256: 'aa', scan: 'INFECTED' }, base.docs[1]], formDataJson: JSON.stringify(fd) }).includes('PHOTO_MISSING'));
  assert.ok(officialBlockers({ ...base, docs: base.docs.filter(d => d.category !== 'SIGNED_FORM'), formDataJson: JSON.stringify(fd) }).includes('FORM_NOT_GENERATED'));
  assert.ok(officialBlockers({ ...base, docs: base.docs.map(d => d.category === 'SIGNED_FORM' ? { ...d, status: 'REJECTED' } : d), formDataJson: JSON.stringify(fd) }).includes('FORM_NOT_GENERATED'));
});
test('امضای پروندهٔ دیگر (کپی‌شده) روی این پرونده معتبر نیست', () => {
  const { base, fd } = pass('PASSPORT');
  const stolen = { ...fd, [RESERVED.sig]: rec('whatever', 'u9', 'r-other') };
  assert.ok(officialBlockers({ ...base, formDataJson: JSON.stringify(stolen) }).includes('SIGNATURE_MISSING'));
});
test('caseGate: مراحل SUBMIT/FINANCE/REVIEW فاکتور و پرداخت را به‌ترتیب الزام می‌کنند', () => {
  const ok = { def: null, requiredInfoMissing: [], docsMissing: [], photoSelectionValid: true, signatureState: 'VALID' as const, formGenerated: true, invoiceIssued: false, paymentVerified: false };
  assert.equal(caseGate(ok, 'SUBMIT').ok, true);
  assert.deepEqual(caseGate(ok, 'FINANCE').blocked, ['INVOICE_NOT_ISSUED']);
  assert.deepEqual(caseGate({ ...ok, invoiceIssued: true }, 'REVIEW').blocked, ['PAYMENT_NOT_VERIFIED']);
  assert.deepEqual(caseGate({ ...ok, invoiceIssued: true, paymentVerified: true, requiredInfoMissing: ['x'], docsMissing: ['TAZKIRA'] }, 'REVIEW').blocked, ['INFO_INCOMPLETE', 'DOCS_INCOMPLETE']);
});

// ---- نگاشت و رندر ----
test('نگاشت: امضا/عکس فقط از رکورد تأییدشده؛ مقدار آزاد فیلد signature/photo نادیده؛ کلیدهای رزرو درز نمی‌کنند', () => {
  const d = mapApplicantToForm({ applicantName: 'احمد رحیمی', phone: '0912', nationalId: '1234', trackingCode: 'T-1', values: { signature: 'data:image/png;base64,AAAA', photo: 'x', __sig: 'y', height: '175' }, profile: { gender: 'MALE', dateOfBirth: new Date('1990-05-01T00:00:00Z'), fatherName: 'کریم', residenceCity: 'مشهد', postalCode: '12345', address: 'نشانی نمونه' } });
  assert.equal(d.signature, undefined); assert.equal(d.photo, undefined); assert.equal(d.__sig, undefined);
  assert.equal(d.gender, 'male'); assert.equal(d.dob, '1990-05-01'); assert.equal(d.height, '175'); assert.equal(d.fatherName, 'کریم'); assert.equal(d.applicantName, 'احمد رحیمی'); assert.equal(d.applicantFather, 'کریم'); assert.equal(d.applicantAddress, 'نشانی نمونه'); assert.equal(d.residenceCity, 'مشهد'); assert.equal(d.postalCode, '12345'); assert.equal(d.firstName, undefined);
});
test('رندر فرم پاسپورت: عکس/امضای تأییدشده درج می‌شود و SVG بدخواه درج نمی‌شود', () => {
  const sigUri = svgToDataUri(strokesToSvg([line()]));
  const html = renderFormHtml(PASSPORT_FORM, { signature: sigUri, photo: 'data:image/jpeg;base64,/9j/AAAA', declName: 'احمد' }, { pages: [0, 1] });
  assert.ok(html.includes('data:image/svg+xml;base64,') && html.includes('data:image/jpeg;base64,/9j/AAAA') && html.includes('احمد<'));
  const evil = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>').toString('base64');
  assert.ok(!renderFormHtml(PASSPORT_FORM, { signature: evil }, { pages: [1] }).includes('svg+xml'));
});

// ---- فاکتور ریالی ----
test('برگهٔ فاکتور به ریال: ×۱۰ فقط یک‌بار، جمع‌بندی و مانده؛ بدون inRial همان تومان', () => {
  const m = { number: 'INV-1', trackingCode: 'T', applicantName: 'a', serviceTitle: 's', issuedAt: new Date(0), validUntil: new Date(0), generatedAt: new Date(0), items: [{ title: 'عکس', quantity: 1, unitAmount: 200000, amount: 200000 }, { title: 'کپی', quantity: 4, unitAmount: 150000, amount: 600000 }], total: 800000, currency: 'IRT', discount: 0, status: 'ISSUED', paymentStatus: 'UNPAID' };
  const r = renderInvoiceSheet({ ...m, inRial: true });
  assert.ok(r.includes('2,000,000') && r.includes('1,500,000') && r.includes('6,000,000') && r.includes('8,000,000 ریال'));
  assert.ok(!r.includes('20,000,000') && !r.includes('80,000,000'));   // ده‌برابر شدن دوباره ندارد
  assert.ok(r.includes('مانده') && r.includes('<b>8,000,000 ریال</b>'));
  const paid = renderInvoiceSheet({ ...m, inRial: true, paidRial: 8_000_000, paymentStatus: 'PAID' });
  assert.ok(paid.includes('<b>0 ریال</b>'));
  assert.ok(renderInvoiceSheet(m).includes('800000 IRT'));
  const storedRial = renderInvoiceSheet({ ...m, currency: 'IRR', total: 8_000_000, items: [{ title: 'خدمت', quantity: 1, unitAmount: 8_000_000, amount: 8_000_000 }], inRial: true, discountRial: 0 });
  assert.ok(storedRial.includes('8,000,000 ریال'));
  assert.ok(!storedRial.includes('80,000,000')); // فاکتور جدید که از قبل ریالی است دوباره ×۱۰ نمی‌شود
});

test('هزینه عکس فقط برای عکس انتخاب‌شده و معتبر همان درخواست و خدمت دارای کادر عکس است', () => {
  const base = { serviceCode: 'PASSPORT', requestId: 'r1', applicantName: 'احمد', docs: [{ id: 'p1', category: 'PHOTO', status: 'PENDING', version: 1, sha256: 'photo-hash', scan: 'CLEAN' }] };
  assert.equal(selectedPhotoChargeCount({ ...base, formDataJson: '{}' }), 0);
  const selected = { __photo: { documentId: 'p1', version: 1, sha256: 'photo-hash', crop: { x: 0, y: 0, w: 0.8, h: 1 }, confirmedAt: '2026-01-01T00:00:00.000Z' } };
  assert.equal(selectedPhotoChargeCount({ ...base, formDataJson: JSON.stringify(selected) }), 1);
  assert.equal(selectedPhotoChargeCount({ ...base, docs: [{ ...base.docs[0], id: 'p2', version: 2, sha256: 'new-hash' }], formDataJson: JSON.stringify(selected) }), 0);
  assert.equal(selectedPhotoChargeCount({ ...base, docs: [{ ...base.docs[0], status: 'REJECTED' }], formDataJson: JSON.stringify(selected) }), 0);
  assert.equal(selectedPhotoChargeCount({ ...base, serviceCode: 'BIRTH', formDataJson: JSON.stringify(selected) }), 0);
});

test('تغییر پروفایل/شماره هویتی خارج از formData امضای قبلی و PDF ذخیره‌شده را باطل می‌کند', () => {
  const docs: any[] = [
    { id: 'p1', category: 'PHOTO', status: 'APPROVED', version: 1, sha256: 'photo-hash', scan: 'CLEAN' },
    { id: 'pdf1', category: 'SIGNED_FORM', status: 'PENDING', version: 1, sha256: 'pdf-hash', scan: 'CLEAN' },
  ];
  const contextA = officialFingerprintContext({ nationalId: 'encrypted-id-v1', phone: '09120000000', profile: { fatherName: 'کریم', residenceCity: 'مشهد', passportNumber: 'P-1' } });
  const contextB = officialFingerprintContext({ nationalId: 'encrypted-id-v2', phone: '09120000000', profile: { fatherName: 'محمد', residenceCity: 'مشهد', passportNumber: 'P-1' } });
  const base = { serviceCode: 'PASSPORT', requestId: 'r1', applicantName: 'احمد', docs };
  const first = evaluateOfficial({ ...base, formDataJson: JSON.stringify({ value: 'same' }), context: contextA });
  const signed = buildSignatureRecord({ requestId: 'r1', requestOwnerId: 'u1', signerUserId: 'u1', strokes: [line()], confirm: true, fingerprint: first.fingerprint });
  const fd: any = { value: 'same', [RESERVED.sig]: signed };
  const withMarker = evaluateOfficial({ ...base, formDataJson: JSON.stringify(fd), context: contextA });
  fd[RESERVED.form] = { fingerprint: withMarker.fingerprint, generatedAt: 't', documentId: 'pdf1', language: 'dari', sha256: 'pdf-hash' };
  assert.equal(evaluateOfficial({ ...base, formDataJson: JSON.stringify(fd), context: contextA }).formGenerated, true);
  const changed = evaluateOfficial({ ...base, formDataJson: JSON.stringify(fd), context: contextB });
  assert.equal(changed.signature, 'STALE');
  assert.equal(changed.formGenerated, false);
});
