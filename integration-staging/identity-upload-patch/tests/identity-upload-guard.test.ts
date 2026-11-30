import test from 'node:test'; import assert from 'node:assert/strict';
import { guardIdentityUpload, sniffImageMime, isIdentityCategory, decideIdentityUpload, IDENTITY_MAX_BYTES, IDENTITY_CATEGORIES } from '../lib/identity-upload-guard';

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const enc = (s: string) => new TextEncoder().encode(s);

test('فقط سه دستهٔ هویتی شناخته می‌شود', () => {
  assert.deepEqual([...IDENTITY_CATEGORIES], ['TAZKIRA', 'PASSPORT', 'AMAYESH']);
  for (const c of ['PHOTO', 'DOCUMENT', '', 'toString', null, 7]) assert.equal(isIdentityCategory(c), false);
});
test('JPEG و PNG واقعی پذیرفته می‌شود', () => {
  assert.deepEqual(guardIdentityUpload({ bytes: jpeg, declaredMime: 'image/jpeg' }), { ok: true, mime: 'image/jpeg' });
  assert.deepEqual(guardIdentityUpload({ bytes: png, declaredMime: 'IMAGE/PNG; charset=x' }), { ok: true, mime: 'image/png' });
  assert.equal(guardIdentityUpload({ bytes: jpeg }).ok, true);
});
test('PDF، HTML، ZIP و SVG حتی با Content-Type تصویر رد می‌شوند', () => {
  for (const b of [enc('%PDF-1.7'), enc('<html><script>'), enc('<svg xmlns='), new Uint8Array([0x50, 0x4b, 3, 4])]) {
    const r = guardIdentityUpload({ bytes: b, declaredMime: 'image/jpeg' }); assert.equal(r.ok, false); if (!r.ok) assert.equal(r.code, 'NOT_AN_IMAGE');
  }
});
test('ناهمخوانی نوع اعلام‌شده با محتوا رد می‌شود', () => {
  const r = guardIdentityUpload({ bytes: png, declaredMime: 'image/jpeg' }); assert.equal(r.ok, false); if (!r.ok) assert.equal(r.code, 'MIME_MISMATCH');
});
test('فایل خالی و بزرگ‌تر از ۵ مگابایت رد می‌شود', () => {
  const e = guardIdentityUpload({ bytes: new Uint8Array(0) }); assert.equal(e.ok === false && e.code, 'EMPTY');
  const big = new Uint8Array(IDENTITY_MAX_BYTES + 1); big.set(jpeg); const r = guardIdentityUpload({ bytes: big }); assert.equal(r.ok === false && r.code, 'TOO_LARGE');
  const edge = new Uint8Array(IDENTITY_MAX_BYTES); edge.set(jpeg); assert.equal(guardIdentityUpload({ bytes: edge }).ok, true);
});
test('sniff: بایت ناقص یا تصادفی null می‌دهد', () => {
  assert.equal(sniffImageMime(new Uint8Array([0xff, 0xd8])), null); assert.equal(sniffImageMime(new Uint8Array([1, 2, 3])), null);
});
test('تصمیم: بدون طبقه‌بندی هرگز تأیید خودکار نیست؛ MISMATCH رد می‌شود؛ خطای موتور = بررسی دستی', async () => {
  assert.deepEqual(await decideIdentityUpload(jpeg, 'TAZKIRA'), { action: 'ACCEPT_PENDING_REVIEW' });
  assert.deepEqual(await decideIdentityUpload(jpeg, 'PASSPORT', async () => 'MATCH'), { action: 'ACCEPT_PENDING_REVIEW' });
  assert.deepEqual(await decideIdentityUpload(jpeg, 'AMAYESH', async () => 'MISMATCH'), { action: 'REJECT', code: 'DOCUMENT_KIND_MISMATCH' });
  assert.deepEqual(await decideIdentityUpload(jpeg, 'AMAYESH', async () => { throw new Error('ocr down'); }), { action: 'ACCEPT_PENDING_REVIEW' });
});
