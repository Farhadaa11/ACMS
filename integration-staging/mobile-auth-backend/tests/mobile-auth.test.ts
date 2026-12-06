import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSessionService } from '../lib/mobile/session-core.ts';
import type { SessionRow, SessionStore } from '../lib/mobile/session-core.ts';
import { handleLogin, handleMfaVerify, handleRefresh, handleLogout } from '../lib/mobile/login-core.ts';
import type { Challenge, ChallengeStore, LoginDeps, WebAuthPort } from '../lib/mobile/login-core.ts';

const PEPPER = 'p'.repeat(40);
class MemStore implements SessionStore {
  rows: SessionRow[] = [];
  async insert(r: SessionRow) { this.rows.push({ ...r }); }
  async findByRefreshHash(h: string) { return this.rows.find(r => r.refreshHash === h) ?? null; }
  async findByAccessHash(h: string) { return this.rows.find(r => r.accessHash === h) ?? null; }
  async rotateCas(id: string, now: number) {
    const r = this.rows.find(x => x.id === id);
    if (!r || r.rotatedAt !== null || r.revokedAt !== null || r.idleExpiresAt <= now || r.absoluteExpiresAt <= now) return false;
    r.rotatedAt = now; return true;
  }
  async revokeFamily(f: string, reason: string, now: number) { for (const r of this.rows) if (r.familyId === f && r.revokedAt === null) { r.revokedAt = now; r.revokedReason = reason; } }
  async revokeAllForUser(u: string, reason: string, now: number) { for (const r of this.rows) if (r.userId === u && r.revokedAt === null) { r.revokedAt = now; r.revokedReason = reason; } }
}
const DAY = 86_400_000;
function setup(allowed = async (_: string) => true) {
  let t = 1_000_000_000_000; const store = new MemStore();
  const svc = createSessionService(store, { pepper: PEPPER, accessTtlMs: 10 * 60_000, idleMs: 14 * DAY, absoluteMs: 30 * DAY, reuseGraceMs: 10_000 }, { now: () => t, userGate: allowed });
  return { store, svc, advance: (ms: number) => { t += ms; }, ctx: { ipHash: 'iph', userAgent: 'ua' } };
}
const mk = (s: ReturnType<typeof setup>, user = 'u1') => s.svc.create({ userId: user, deviceId: 'd'.repeat(22), ...s.ctx });

test('رمز خام refresh/access هرگز در ذخیره‌سازی نیست؛ فقط هش', async () => {
  const s = setup(); const t = await mk(s);
  const dump = JSON.stringify(s.store.rows);
  assert.ok(!dump.includes(t.refreshToken) && !dump.includes(t.accessToken));
  assert.notEqual(t.accessToken, t.refreshToken);
  assert.equal(t.expiresIn, 600);
});
test('pepper کوتاه رد می‌شود (شکست راه‌اندازی)', () => {
  assert.throws(() => createSessionService(new MemStore(), { pepper: 'short', accessTtlMs: 1, idleMs: 1, absoluteMs: 1, reuseGraceMs: 1 }, { userGate: async () => true }));
});
test('access معتبر است و پس از انقضا/دستکاری نه', async () => {
  const s = setup(); const t = await mk(s);
  assert.equal((await s.svc.authenticate(t.accessToken))?.userId, 'u1');
  assert.equal(await s.svc.authenticate(t.accessToken + 'x'), null);
  assert.equal(await s.svc.authenticate(t.refreshToken), null); // refresh به‌جای access قبول نمی‌شود
  assert.equal(await s.svc.authenticate(undefined), null);
  s.advance(10 * 60_000); assert.equal(await s.svc.authenticate(t.accessToken), null);
});
test('rotation: دو refresh هم‌زمان با یک توکن ⇒ فقط یکی موفق و خانواده زنده می‌ماند', async () => {
  const s = setup(); const t = await mk(s);
  const [a, b] = await Promise.all([s.svc.refresh(t.refreshToken, s.ctx), s.svc.refresh(t.refreshToken, s.ctx)]);
  assert.equal([a, b].filter(r => r.ok).length, 1);
  const win = [a, b].find(r => r.ok)!; assert.ok(win.ok);
  assert.equal((await s.svc.authenticate(win.tokens.accessToken))?.userId, 'u1');
  assert.equal(await s.svc.authenticate(t.accessToken), null); // access قدیمی ابطال شد
  assert.ok((await s.svc.refresh(win.tokens.refreshToken, s.ctx)).ok);
});
test('reuse detection: استفادهٔ مجدد از refresh قدیمی بعد از پنجره ⇒ ابطال کل خانواده', async () => {
  const s = setup(); const t0 = await mk(s);
  const r1 = await s.svc.refresh(t0.refreshToken, s.ctx); assert.ok(r1.ok);
  s.advance(60_000);
  const bad = await s.svc.refresh(t0.refreshToken, s.ctx);
  assert.deepEqual([bad.ok, !bad.ok && bad.reason], [false, 'REUSE_DETECTED']);
  assert.equal(await s.svc.authenticate(r1.ok ? r1.tokens.accessToken : ''), null);
  assert.equal((await s.svc.refresh(r1.ok ? r1.tokens.refreshToken : '', s.ctx)).ok, false);
  assert.ok(s.store.rows.every(r => r.revokedAt !== null));
});
test('انقضای idle و absolute؛ absolute با چرخش تمدید نمی‌شود', async () => {
  const s = setup(); const t = await mk(s);
  s.advance(14 * DAY); assert.equal((await s.svc.refresh(t.refreshToken, s.ctx)).ok, false); // idle
  const s2 = setup(); let tok = await mk(s2); const abs = s2.store.rows[0].absoluteExpiresAt;
  for (let i = 0; i < 4; i++) { s2.advance(10 * DAY); const r = await s2.svc.refresh(tok.refreshToken, s2.ctx); if (i < 2) { assert.ok(r.ok); if (r.ok) tok = r.tokens; } else { assert.equal(r.ok, false); break; } }
  assert.ok(s2.store.rows.every(r => r.absoluteExpiresAt === abs));
});
test('کاربر مسدودشده/غیرمجاز: refresh رد و خانواده ابطال می‌شود', async () => {
  let ok = true; const s = setup(async () => ok); const t = await mk(s);
  ok = false; const r = await s.svc.refresh(t.refreshToken, s.ctx);
  assert.deepEqual([r.ok, !r.ok && r.reason], [false, 'USER_BLOCKED']);
  assert.equal(await s.svc.authenticate(t.accessToken), null);
});
test('توکن دستکاری‌شده/نامعتبر/غیررشته ⇒ INVALID', async () => {
  const s = setup(); const t = await mk(s);
  for (const bad of [t.refreshToken.slice(1), 'x', '', null, 5, 'a'.repeat(500), t.accessToken]) assert.equal((await s.svc.refresh(bad, s.ctx)).ok, false);
});
test('logout idempotent و کل خانواده را می‌بندد؛ logoutAll همهٔ نشست‌های کاربر', async () => {
  const s = setup(); const t = await mk(s); const o = await mk(s, 'u2');
  assert.equal((await s.svc.logout(t.refreshToken)).userId, 'u1'); assert.deepEqual(await s.svc.logout(t.refreshToken), { userId: 'u1' });
  assert.deepEqual(await s.svc.logout('nope'), {}); assert.equal(await s.svc.authenticate(t.accessToken), null);
  const a = await mk(s, 'u3'); const b = await mk(s, 'u3'); await s.svc.logoutAll('u3');
  assert.equal(await s.svc.authenticate(a.accessToken), null); assert.equal(await s.svc.authenticate(b.accessToken), null);
  assert.ok(await s.svc.authenticate(o.accessToken));
});

// ---------- جریان ورود ----------
class MemChallenges implements ChallengeStore {
  m = new Map<string, Challenge>();
  async create(c: Omit<Challenge, 'attempts'>) { this.m.set(c.idHash, { ...c, attempts: 0 }); }
  async get(h: string) { return this.m.get(h) ?? null; }
  async addAttempt(h: string) { const c = this.m.get(h); if (!c) return 0; return ++c.attempts; }
  async consume(h: string) { return this.m.delete(h); }
}
const DEV = { deviceId: 'D'.repeat(22), deviceLabel: 'Pixel', platform: 'android', appVersion: '0.1.0' };
function login(opts: { creds?: any; mfa?: 'OK' | 'INVALID' | 'LOCKED'; allowed?: boolean; limitAfter?: number } = {}) {
  let t = 5_000; const slept: number[] = []; const audits: any[] = []; const store = new MemStore(); let n = 0; let calls = 0;
  const web: WebAuthPort = {
    verifyCredentials: async () => opts.creds ?? { status: 'OK', user: { id: 'u1', role: 'CITIZEN' } },
    verifyMfa: async () => opts.mfa ?? 'OK', isUserAllowed: async () => opts.allowed ?? true,
  };
  const sessions = createSessionService(store, { pepper: PEPPER, accessTtlMs: 600_000, idleMs: 14 * DAY, absoluteMs: 30 * DAY, reuseGraceMs: 10_000 }, { now: () => t, userGate: web.isUserAllowed });
  const challenges = new MemChallenges(); const devices: any[] = [];
  const d: LoginDeps = {
    sessions, web, challenges, devices: { upsert: async x => { devices.push(x); } }, audit: (e, x) => { audits.push({ e, ...x }); },
    limiter: { consume: async () => (opts.limitAfter !== undefined && ++calls > opts.limitAfter ? { allowed: false, retryAfterSec: 42 } : { allowed: true }) },
    hashKey: v => createHash('sha256').update(v).digest('hex'), randomId: () => 'C'.repeat(31) + String(++n).padStart(2, '0'),
    now: () => t, sleep: async ms => { slept.push(ms); t += ms; }, minFailureMs: 300,
  };
  return { d, store, challenges, audits, slept, devices, advance: (ms: number) => { t += ms; } };
}
const req = (body: unknown) => ({ body, ip: '1.2.3.4', userAgent: 'ua', requestId: 'rid' });

test('ورود موفق: توکن، دستگاه ثبت، audit بدون راز', async () => {
  const L = login(); const o = await handleLogin(L.d, req({ username: ' Ali ', password: 'pw', ...DEV }));
  assert.equal(o.http, 200); assert.ok(o.body.accessToken && o.body.refreshToken); assert.equal(o.body.expiresIn, 600);
  assert.equal(L.devices.length, 1);
  assert.ok(!JSON.stringify(L.audits).includes(String(o.body.accessToken)) && !JSON.stringify(L.audits).includes('pw'));
  assert.equal(L.audits[0].e, 'MOBILE_LOGIN_OK');
});
test('پیام شکست عمومی و زمان یکسان: کاربر نیست = رمز غلط', async () => {
  const L = login({ creds: { status: 'INVALID' } });
  const o = await handleLogin(L.d, req({ username: 'x', password: 'y', ...DEV }));
  assert.deepEqual([o.http, o.body.code, o.body.error], [401, 'INVALID_CREDENTIALS', 'Invalid credentials.']);
  assert.equal(L.slept[0], 300); // پدینگ تا کف زمان
});
test('قفل ⇒ ۴۲۳؛ rate limit ⇒ ۴۲۹ + Retry-After؛ ورودی نامعتبر ⇒ ۴۰۰', async () => {
  assert.equal((await handleLogin(login({ creds: { status: 'LOCKED' } }).d, req({ username: 'x', password: 'y', ...DEV }))).http, 423);
  const r = await handleLogin(login({ limitAfter: 0 }).d, req({ username: 'x', password: 'y', ...DEV }));
  assert.deepEqual([r.http, r.headers?.['Retry-After']], [429, '42']);
  const L = login();
  for (const b of [null, [], {}, { username: 'x', password: 'y' }, { username: 'x', password: 'y', ...DEV, deviceId: 'bad id' }, { username: '', password: 'y', ...DEV }, { username: 'x', password: 'p'.repeat(2000), ...DEV }]) assert.equal((await handleLogin(L.d, req(b))).http, 400);
});
test('نقش غیر CITIZEN (کارمند/ادمین) ⇒ ۴۰۳ و هیچ نشستی ساخته نمی‌شود', async () => {
  for (const role of ['ADMIN', 'OFFICER', 'STAFF']) {
    const L = login({ creds: { status: 'OK', user: { id: 's1', role } } });
    const o = await handleLogin(L.d, req({ username: 'x', password: 'y', ...DEV }));
    assert.deepEqual([o.http, o.body.code, L.store.rows.length], [403, 'ROLE_NOT_ALLOWED', 0]);
  }
  const L = login({ creds: { status: 'MFA_REQUIRED', user: { id: 's1', role: 'ADMIN' } } });
  assert.equal((await handleLogin(L.d, req({ username: 'x', password: 'y', ...DEV }))).http, 403);
  assert.equal(L.challenges.m.size, 0);
});
test('MFA: قبل از کد هیچ توکنی نیست؛ کد درست توکن می‌دهد؛ چالش یک‌بارمصرف است', async () => {
  const L = login({ creds: { status: 'MFA_REQUIRED', user: { id: 'u1', role: 'CITIZEN' } } });
  const o = await handleLogin(L.d, req({ username: 'x', password: 'y', ...DEV }));
  assert.equal(o.http, 200); assert.equal(o.body.mfaRequired, true); assert.ok(!('accessToken' in o.body) && !('refreshToken' in o.body)); assert.equal(L.store.rows.length, 0);
  const cid = String(o.body.challengeId); assert.ok(![...L.challenges.m.keys()].includes(cid)); // فقط هش ذخیره می‌شود
  const v = await handleMfaVerify(L.d, req({ challengeId: cid, code: '123456' }));
  assert.equal(v.http, 200); assert.ok(v.body.accessToken);
  assert.equal((await handleMfaVerify(L.d, req({ challengeId: cid, code: '123456' }))).body.code, 'MFA_CHALLENGE_EXPIRED');
  assert.equal(L.store.rows.length, 1);
});
test('OTP login binds the backend verification challenge to the mobile session challenge', async () => {
  const L = login({ creds: { status: 'MFA_REQUIRED', user: { id: 'u1', role: 'CITIZEN' } } });
  let credentialChallenge = '';
  let verificationChallenge = '';
  L.d.web.verifyCredentials = async (input) => {
    credentialChallenge = input.challengeId;
    assert.equal(input.ip, '1.2.3.4');
    return { status: 'MFA_REQUIRED', user: { id: 'u1', role: 'CITIZEN' } };
  };
  L.d.web.verifyMfa = async (_userId, _code, challengeId) => {
    verificationChallenge = challengeId;
    return 'OK';
  };
  const started = await handleLogin(L.d, req({ username: 'x', password: 'y', ...DEV }));
  assert.equal(started.http, 200);
  assert.equal(started.body.mfaRequired, true);
  assert.equal(started.body.challengeId, credentialChallenge);
  assert.equal(L.store.rows.length, 0);
  const verified = await handleMfaVerify(L.d, req({ challengeId: credentialChallenge, code: '123456' }));
  assert.equal(verified.http, 200);
  assert.equal(verificationChallenge, credentialChallenge);
  assert.ok(verified.body.accessToken);
});
test('required verification setup and code delivery failures never issue a challenge or session', async () => {
  for (const [status, http, code] of [
    ['MFA_SETUP_REQUIRED', 403, 'MFA_SETUP_REQUIRED'],
    ['MFA_RATE_LIMITED', 429, 'RATE_LIMITED'],
    ['MFA_DELIVERY_FAILED', 503, 'MFA_DELIVERY_FAILED'],
  ] as const) {
    const L = login({ creds: { status, user: { id: 'u1', role: 'CITIZEN' } } });
    const result = await handleLogin(L.d, req({ username: 'x', password: 'y', ...DEV }));
    assert.deepEqual([result.http, result.body.code], [http, code]);
    assert.equal(result.body.accessToken, undefined);
    assert.equal(L.store.rows.length, 0);
    assert.equal(L.challenges.m.size, 0);
  }
});
test('MFA: ۵ کد غلط ⇒ چالش می‌سوزد حتی با کد درست بعدی؛ انقضای زمانی؛ چالش ساختگی', async () => {
  const L = login({ creds: { status: 'MFA_REQUIRED', user: { id: 'u1', role: 'CITIZEN' } }, mfa: 'INVALID' });
  const cid = String((await handleLogin(L.d, req({ username: 'x', password: 'y', ...DEV }))).body.challengeId);
  for (let i = 0; i < 5; i++) assert.equal((await handleMfaVerify(L.d, req({ challengeId: cid, code: '000000' }))).body.code, 'MFA_INVALID');
  assert.equal((await handleMfaVerify(L.d, req({ challengeId: cid, code: '000000' }))).body.code, 'MFA_CHALLENGE_EXPIRED');
  assert.equal(L.store.rows.length, 0);
  const L2 = login({ creds: { status: 'MFA_REQUIRED', user: { id: 'u1', role: 'CITIZEN' } } });
  const c2 = String((await handleLogin(L2.d, req({ username: 'x', password: 'y', ...DEV }))).body.challengeId);
  L2.advance(5 * 60_000 + 1); assert.equal((await handleMfaVerify(L2.d, req({ challengeId: c2, code: '123456' }))).http, 401);
  assert.equal((await handleMfaVerify(L2.d, req({ challengeId: 'Z'.repeat(40), code: '123456' }))).body.code, 'MFA_CHALLENGE_EXPIRED');
});
test('MFA: کاربر در فاصلهٔ چالش مسدود شود ⇒ ۴۰۳ بدون توکن', async () => {
  const L = login({ creds: { status: 'MFA_REQUIRED', user: { id: 'u1', role: 'CITIZEN' } }, allowed: false });
  const cid = String((await handleLogin(L.d, req({ username: 'x', password: 'y', ...DEV }))).body.challengeId);
  const v = await handleMfaVerify(L.d, req({ challengeId: cid, code: '123456' }));
  assert.deepEqual([v.http, L.store.rows.length], [403, 0]);
});
test('refresh/logout از طریق هندلرها؛ پاسخ ۴۰۱ بدون افشای دلیل؛ audit برای reuse', async () => {
  const L = login(); const o = await handleLogin(L.d, req({ username: 'x', password: 'y', ...DEV }));
  const rt = String(o.body.refreshToken);
  const r1 = await handleRefresh(L.d, req({ refreshToken: rt })); assert.equal(r1.http, 200); assert.notEqual(r1.body.refreshToken, rt);
  L.advance(60_000);
  const bad = await handleRefresh(L.d, req({ refreshToken: rt }));
  assert.deepEqual([bad.http, bad.body.code], [401, 'INVALID_TOKEN']);
  assert.ok(L.audits.some(a => a.e === 'MOBILE_REUSE_DETECTED'));
  assert.equal((await handleRefresh(L.d, req({ refreshToken: 'garbage' }))).http, 401);
  assert.equal((await handleRefresh(L.d, req(null))).http, 401);
  assert.equal((await handleLogout(L.d, req({ refreshToken: 'garbage' }))).http, 200);
});
test('هیچ توکن/رمز/کد در audit یا بدنهٔ خطا نیست', async () => {
  const L = login({ creds: { status: 'INVALID' } });
  const o = await handleLogin(L.d, req({ username: 'alice', password: 'S3cretPass!', ...DEV }));
  const blob = JSON.stringify([L.audits, o.body]); assert.ok(!blob.includes('S3cretPass!') && !blob.includes('alice'));
});
