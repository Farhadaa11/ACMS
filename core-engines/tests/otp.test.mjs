import test from 'node:test'; import assert from 'node:assert/strict';
import * as E from '../src/index.mjs';
const PEPPER = 'p'.repeat(40);
function mem() { // store + limiter در حافظه (فقط برای تست؛ نه production)
  const rows = new Map(), hits = new Map();
  return {
    rows,
    store: { async create(r) { rows.set(r.idHash, { ...r }); }, async attempt(h) { const r = rows.get(h); if (!r) return null; r.attempts++; return { ...r }; }, async consume(h) { const r = rows.get(h); if (!r || r.consumedAt) return false; r.consumedAt = Date.now(); return true; } },
    limiter: { async allow(k, lim, win) { const n = (hits.get(k) ?? 0) + 1; hits.set(k, n); return n <= lim ? { ok: true } : { ok: false, retryAfterSec: Math.ceil(win / 1000) }; } },
    reset() { hits.clear(); },
  };
}
const setup = () => { const m = mem(), sent = []; return { ...m, sent, sms: { async send(x) { sent.push(x); } }, findUserByPhone: async (p) => (p === '+989121234567' ? { id: 'u1' } : null) }; };
const req = (s, over = {}) => E.requestLoginOtp({ phone: '+989121234567', ip: '1.1.1.1', pepper: PEPPER, store: s.store, sms: s.sms, limiter: s.limiter, findUserByPhone: s.findUserByPhone, ...over });
const codeOf = (s) => s.sent.at(-1).text.match(/\d{6}/)[0];
test('شماره: نرمال‌سازی، ارقام فارسی، و عدم حدس کشور', () => {
  assert.deepEqual(E.normalizePhone('+98 912 123 4567'), { ok: true, e164: '+989121234567' });
  assert.equal(E.normalizePhone('۰۰۹۸۹۱۲۱۲۳۴۵۶۷').e164, '+989121234567');
  assert.equal(E.normalizePhone('09121234567').code, 'PHONE_COUNTRY_REQUIRED');
  assert.equal(E.normalizePhone('09121234567', { defaultCountryCode: '98' }).e164, '+989121234567');
  assert.equal(E.normalizePhone('+12').code, 'PHONE_FORMAT');
  assert.equal(E.maskPhone('+989121234567'), '+98*******567');
});
test('کد ۶ رقمی با صفر ابتدایی و متن پیامک بدون اطلاعات هویتی', () => {
  assert.equal(E.generateOtp(6, () => 42), '000042');
  const t = E.smsText('123456', 120); assert.ok(t.includes('123456')); assert.ok(!/نام|پاسپورت|تذکره/.test(t));
});
test('جریان موفق: درخواست ← پیامک به همان شماره ← تأیید ← userId', async () => {
  const s = setup(); const r = await req(s);
  assert.equal(r.ok, true); assert.equal(s.sent.length, 1); assert.equal(s.sent[0].to, '+989121234567');
  const v = await E.verifyLoginOtp({ challengeId: r.challengeId, code: codeOf(s), pepper: PEPPER, store: s.store });
  assert.deepEqual(v, { ok: true, userId: 'u1' });
});
test('فقط هش در ذخیره‌گاه است، نه کد خام و نه challengeId خام', async () => {
  const s = setup(); const r = await req(s); const dump = JSON.stringify([...s.rows.values()]);
  assert.ok(!dump.includes(codeOf(s))); assert.ok(!dump.includes(r.challengeId));
});
test('یک‌بارمصرف: دومین تأیید با همان کد رد می‌شود؛ دو تأیید هم‌زمان فقط یکی برنده', async () => {
  const s = setup(); const r = await req(s); const a = { challengeId: r.challengeId, code: codeOf(s), pepper: PEPPER, store: s.store };
  const [x, y] = await Promise.all([E.verifyLoginOtp(a), E.verifyLoginOtp(a)]);
  assert.equal([x, y].filter((z) => z.ok).length, 1);
  assert.equal((await E.verifyLoginOtp(a)).code, 'OTP_INVALID');
});
test('کد غلط: شمارش تلاش، و بعد از سقف حتی کد درست هم قفل است', async () => {
  const s = setup(); const r = await req(s); const good = codeOf(s), bad = good === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await E.verifyLoginOtp({ challengeId: r.challengeId, code: bad, pepper: PEPPER, store: s.store })).code, 'OTP_INVALID');
  assert.equal((await E.verifyLoginOtp({ challengeId: r.challengeId, code: good, pepper: PEPPER, store: s.store })).code, 'OTP_LOCKED');
});
test('انقضا', async () => {
  const s = setup(); const r = await req(s); const t = Date.now() + 121_000;
  assert.equal((await E.verifyLoginOtp({ challengeId: r.challengeId, code: codeOf(s), pepper: PEPPER, store: s.store, now: () => t })).code, 'OTP_EXPIRED');
});
test('شمارهٔ ناشناس: پاسخ موفق عمومی، بدون پیامک، و تأیید رد می‌شود', async () => {
  const s = setup(); const r = await req(s, { phone: '+989351111111' });
  assert.equal(r.ok, true); assert.equal(r.expiresInSec, 120); assert.equal(s.sent.length, 0); assert.equal(s.rows.size, 0);
  assert.equal((await E.verifyLoginOtp({ challengeId: r.challengeId, code: '123456', pepper: PEPPER, store: s.store })).code, 'OTP_INVALID');
});
test('cooldown ارسال مجدد و سقف ارسال در ۱۵ دقیقه', async () => {
  const s = setup(); assert.equal((await req(s)).ok, true);
  assert.equal((await req(s)).code, 'RESEND_TOO_SOON');
  const s3 = setup(); const cnt = new Map();
  const lim3 = { async allow(k, l) { const n = (cnt.get(k) ?? 0) + 1; cnt.set(k, n); return k.startsWith('otp:cool') ? { ok: true } : n <= l ? { ok: true } : { ok: false, retryAfterSec: 900 }; } };
  const res = []; for (let i = 0; i < 4; i++) res.push(await req(s3, { limiter: lim3, ip: 'x' + i }));
  assert.deepEqual(res.map((r) => r.ok), [true, true, true, false]); assert.equal(res[3].code, 'RATE_LIMITED'); assert.equal(s3.sent.length, 3);
});
test('شکست ارسال پیامک: چالش باطل می‌شود و کد قابل استفاده نیست', async () => {
  const s = setup(); const r = await req(s, { sms: { async send() { throw new Error('down'); } } });
  assert.equal(r.code, 'SMS_SEND_FAILED'); assert.ok([...s.rows.values()].every((x) => x.consumedAt));
});
test('pepper ضعیف/نبود ⇒ خطا (fail-closed)', async () => {
  const s = setup(); await assert.rejects(() => req(s, { pepper: 'short' }), /OTP_PEPPER_REQUIRED/);
  await assert.rejects(() => E.verifyLoginOtp({ challengeId: 'x'.repeat(30), code: '123456', pepper: '', store: s.store }), /OTP_PEPPER_REQUIRED/);
});
test('ورودی نامعتبر verify بدون لمس ذخیره‌گاه رد می‌شود', async () => {
  const s = setup(); let touched = false; const store = { ...s.store, attempt: async () => { touched = true; return null; } };
  for (const [c, id] of [['abc', 'x'.repeat(30)], ['123456', 'short']]) assert.equal((await E.verifyLoginOtp({ challengeId: id, code: c, pepper: PEPPER, store })).code, 'OTP_INVALID');
  assert.equal(touched, false);
});
