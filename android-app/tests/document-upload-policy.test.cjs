const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let policy; test.before(async () => { policy = await import('../src/lib/api/documentUploadPolicy.mjs'); });
const valid = (o = {}) => ({ name: 'tazkira.jpg', size: 1024, type: 'image/jpeg', ...o });
test('accepts JPEG, JFIF and PNG images and normalizes MIME', () => {
  assert.equal(policy.validateDocumentUploadMetadata(valid({ type: 'IMAGE/JPEG' })).type, 'image/jpeg');
  assert.equal(policy.validateDocumentUploadMetadata(valid({ name: 'images.jfif' })).name, 'images.jfif');
  assert.equal(policy.validateDocumentUploadMetadata(valid({ name: 'card.PNG', type: 'image/png' })).type, 'image/png');
});
test('rejects PDF and every non-image type', () => {
  for (const [name, type] of [['a.pdf', 'application/pdf'], ['a.html', 'text/html'], ['a.zip', 'application/zip'], ['a.gif', 'image/gif'], ['a.webp', 'image/webp'], ['a.svg', 'image/svg+xml']])
    assert.throws(() => policy.validateDocumentUploadMetadata(valid({ name, type })), /UPLOAD_MIME_NOT_ALLOWED/);
});
test('rejects MIME/extension mismatch and extensionless names', () => {
  assert.throws(() => policy.validateDocumentUploadMetadata(valid({ name: 'x.png' })), /UPLOAD_EXTENSION_MISMATCH/);
  assert.throws(() => policy.validateDocumentUploadMetadata(valid({ name: 'noext' })), /UPLOAD_EXTENSION_MISMATCH/);
});
test('rejects empty, unsafe and over-limit sizes', () => { for (const size of [0, -1, 5 * 1024 * 1024 + 1, 1.5]) assert.throws(() => policy.validateDocumentUploadMetadata(valid({ size })), /UPLOAD_SIZE_INVALID/); });
test('rejects path-like, oversized and control-character names', () => {
  for (const name of ['', '  ', '../a.jpg', 'a\\b.jpg', 'x'.repeat(181) + '.jpg', 'bad\nname.jpg']) assert.throws(() => policy.validateDocumentUploadMetadata(valid({ name })));
});
test('only the three approved identity document kinds are allowed', () => {
  assert.deepEqual(Object.keys(policy.DOCUMENT_KINDS), ['TAZKIRA', 'PASSPORT', 'AMAYESH']);
  for (const k of Object.keys(policy.DOCUMENT_KINDS)) assert.equal(policy.validateDocumentKind(k), k);
  for (const k of ['OTHER', '', 'toString', '__proto__', null, undefined, 5]) assert.throws(() => policy.validateDocumentKind(k), /UPLOAD_KIND_NOT_ALLOWED/);
});
test('magic-byte sniffing identifies real JPEG/PNG and rejects disguised files', () => {
  assert.equal(policy.sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(policy.sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
  assert.equal(policy.sniffImageType(new TextEncoder().encode('%PDF-1.7')), null);
  assert.equal(policy.sniffImageType(new TextEncoder().encode('<html><script>')), null);
  assert.equal(policy.sniffImageType(new Uint8Array([])), null);
});
test('quality hints are advisory: low resolution and wrong aspect ratio', () => {
  assert.deepEqual(policy.documentQualityHints('TAZKIRA', 1600, 1010), []);
  assert.deepEqual(policy.documentQualityHints('PASSPORT', 1000, 1400), []);
  assert.deepEqual(policy.documentQualityHints('TAZKIRA', 250, 158), ['LOW_RESOLUTION']);
  assert.deepEqual(policy.documentQualityHints('PASSPORT', 1600, 1010), ['UNEXPECTED_ASPECT_RATIO']);
  assert.deepEqual(policy.documentQualityHints('TAZKIRA', NaN, 5), ['DIMENSIONS_UNKNOWN']);
});
test('the three sample files provided by the owner pass magic-byte and extension checks', () => {
  const dir = '/mnt/user-data/uploads'; if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir).filter(n => /\.(jpg|jfif|png)$/i.test(n))) {
    const b = fs.readFileSync(path.join(dir, f)); const type = policy.sniffImageType(b);
    assert.ok(type, f); assert.doesNotThrow(() => policy.validateDocumentUploadMetadata({ name: f, size: b.length, type }));
  }
});
test('normal camera file names with digits, dashes and Persian letters are accepted', () => {
  for (const name of ['IMG_20260913_092440_899.jpg', 'scan-2.png', 'تذکره_الکترونیکی.png', 'a b (1).jpeg'])
    assert.doesNotThrow(() => policy.validateDocumentUploadMetadata({ name, size: 10, type: /png$/i.test(name) ? 'image/png' : 'image/jpeg' }), name);
});
