import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base32Encode, base32Decode, hotp, totp, verifyTotp, normalizeCode, otpauthUri, stepAt,
  generateRecoveryCodes, hashRecoveryCode, findRecoveryCode, looksLikeRecoveryCode, generateSecret,
} from '../lib/totp-core';

// بردارهای رسمی RFC 6238 (ضمیمهٔ B، SHA-1، رمز ASCII «12345678901234567890»)؛ کد ۸رقمی RFC را به ۶ رقم آخر برش می‌دهیم.
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));
const RFC_VECTORS: Array<[number, string]> = [
  [59, '287082'], [1111111109, '081804'], [1111111111, '050471'],
  [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130'],
];

test('TOTP: بردارهای رسمی RFC 6238', () => {
  for (const [seconds, expected] of RFC_VECTORS) assert.equal(totp(RFC_SECRET, seconds * 1000), expected, `t=${seconds}`);
});

test('HOTP: بردارهای رسمی RFC 4226', () => {
  const expected = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
  expected.forEach((code, counter) => assert.equal(hotp(RFC_SECRET, counter), code));
});

test('Base32: رفت‌وبرگشت و رد نویسهٔ نامعتبر', () => {
  const raw = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255, 7]);
  assert.deepEqual(base32Decode(base32Encode(raw)), raw);
  assert.equal(base32Encode(Buffer.from('foobar')), 'MZXW6YTBOI');
  assert.deepEqual(base32Decode('mzxw 6ytb-oi==').toString(), 'foobar');
  assert.throws(() => base32Decode('MZXW1'), /INVALID_BASE32/);
});

test('verifyTotp: پنجرهٔ ±۱ گام؛ بیرون از آن رد می‌شود', () => {
  const now = 1_700_000_000_000;
  const cur = stepAt(now);
  assert.equal(verifyTotp(RFC_SECRET, hotp(RFC_SECRET, cur), now), cur);
  assert.equal(verifyTotp(RFC_SECRET, hotp(RFC_SECRET, cur - 1), now), cur - 1);
  assert.equal(verifyTotp(RFC_SECRET, hotp(RFC_SECRET, cur + 1), now), cur + 1);
  assert.equal(verifyTotp(RFC_SECRET, hotp(RFC_SECRET, cur - 2), now), null);
  assert.equal(verifyTotp(RFC_SECRET, hotp(RFC_SECRET, cur + 2), now), null);
});

test('verifyTotp: replay — گام استفاده‌شده یا قدیمی‌تر پذیرفته نمی‌شود', () => {
  const now = 1_700_000_000_000;
  const cur = stepAt(now);
  const code = hotp(RFC_SECRET, cur);
  const first = verifyTotp(RFC_SECRET, code, now, null);
  assert.equal(first, cur);
  assert.equal(verifyTotp(RFC_SECRET, code, now, first), null);
  assert.equal(verifyTotp(RFC_SECRET, hotp(RFC_SECRET, cur - 1), now, first), null);
  assert.equal(verifyTotp(RFC_SECRET, hotp(RFC_SECRET, cur + 1), now, first), cur + 1);
});

test('verifyTotp: ورودی نامعتبر و ارقام فارسی/عربی', () => {
  const now = 1_700_000_000_000;
  const code = hotp(RFC_SECRET, stepAt(now));
  assert.equal(verifyTotp(RFC_SECRET, '', now), null);
  assert.equal(verifyTotp(RFC_SECRET, '12345', now), null);
  assert.equal(verifyTotp(RFC_SECRET, '1234567', now), null);
  assert.equal(verifyTotp(RFC_SECRET, null, now), null);
  const fa = code.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  const ar = code.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  assert.equal(normalizeCode(fa), code);
  assert.equal(verifyTotp(RFC_SECRET, fa, now), stepAt(now));
  assert.equal(verifyTotp(RFC_SECRET, ar + ' ', now), stepAt(now));
});

test('otpauth URI: پارامترهای استاندارد و escape برچسب', () => {
  const uri = otpauthUri('JBSWY3DPEHPK3PXP', 'ali.k@acms', 'ACMS');
  const u = new URL(uri);
  assert.equal(u.protocol, 'otpauth:');
  assert.equal(u.host, 'totp');
  assert.equal(decodeURIComponent(u.pathname), '/ACMS:ali.k@acms');
  assert.equal(u.searchParams.get('secret'), 'JBSWY3DPEHPK3PXP');
  assert.equal(u.searchParams.get('issuer'), 'ACMS');
  assert.equal(u.searchParams.get('digits'), '6');
  assert.equal(u.searchParams.get('period'), '30');
});

test('راز تازه: ۱۶۰ بیت، یکتا، و کدی که تولید می‌کند خودش تأیید می‌شود', () => {
  const a = generateSecret();
  const b = generateSecret();
  assert.notEqual(a, b);
  assert.equal(base32Decode(a).length, 20);
  const now = Date.now();
  assert.equal(verifyTotp(a, totp(a, now), now), stepAt(now));
});

test('کدهای بازیابی: قالب، یکتایی، هش، مقایسهٔ بدون حساسیت به نویسه، رد کد دیگر', () => {
  const key = 'k'.repeat(32);
  const codes = generateRecoveryCodes();
  assert.equal(codes.length, 8);
  assert.equal(new Set(codes).size, 8);
  for (const c of codes) assert.match(c, /^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
  const hashes = codes.map((c) => hashRecoveryCode(c, key));
  assert.ok(hashes.every((h) => /^[0-9a-f]{64}$/.test(h)));
  assert.equal(findRecoveryCode(hashes, codes[3], key), 3);
  assert.equal(findRecoveryCode(hashes, codes[5].toLowerCase().replace('-', ' '), key), 5);
  assert.equal(findRecoveryCode(hashes, 'AAAAA-AAAAA', key), -1);
  assert.equal(findRecoveryCode(hashes, codes[0], 'x'.repeat(32)), -1, 'کلید دیگر ← هش دیگر');
  assert.equal(findRecoveryCode([], codes[0], key), -1);
});

test('looksLikeRecoveryCode: ۶ رقم کد TOTP است، ۱۰ نویسه کد بازیابی', () => {
  assert.equal(looksLikeRecoveryCode('ABCDE-FGHJK'), true);
  assert.equal(looksLikeRecoveryCode('abcdefghjk'), true);
  assert.equal(looksLikeRecoveryCode('123456'), false);
  assert.equal(looksLikeRecoveryCode(''), false);
});
