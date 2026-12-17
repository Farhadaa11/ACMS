import { test, before } from 'node:test';
import assert from 'node:assert';
// The gate module imports lib/db (PrismaClient instantiation only, no query is
// issued because findLatest is injected). Provide a dummy URL so the client
// can be constructed without a real database.
process.env.DATABASE_URL ??= 'postgresql://user:pass@localhost:5432/acms_test?sslmode=require';
process.env.DIRECT_URL ??= process.env.DATABASE_URL;

let videoGateActive: (env?: NodeJS.ProcessEnv) => boolean;
let videoFreshHours: (env?: NodeJS.ProcessEnv) => number;
let checkVerificationVideoGate: any;
before(async () => {
  const mod = await import('../lib/identity/video-gate');
  videoGateActive = mod.videoGateActive;
  videoFreshHours = mod.videoFreshHours;
  checkVerificationVideoGate = mod.checkVerificationVideoGate;
});
type Evidence = { at: Date; actualDurationSec: number | null; scan: string | null };
const NOW = new Date('2026-12-13T12:00:00Z');
const fresh = (sec: number, agoHours = 1, scan: string | null = 'CLEAN'): Evidence => ({
  at: new Date(NOW.getTime() - agoHours * 3_600_000),
  actualDurationSec: sec,
  scan,
});
const gate = (ev: Evidence | null, env: NodeJS.ProcessEnv = {}) =>
  checkVerificationVideoGate('citizen-1', { now: NOW, env, findLatest: async () => ev });

test('gate activation: =1 forces on, =0 forces off, unset follows NODE_ENV', () => {
  assert.equal(videoGateActive({ ACMS_REQUIRE_VERIFICATION_VIDEO: '1', NODE_ENV: 'development' }), true);
  assert.equal(videoGateActive({ ACMS_REQUIRE_VERIFICATION_VIDEO: '0', NODE_ENV: 'production' }), false);
  assert.equal(videoGateActive({ NODE_ENV: 'production' }), true);
  assert.equal(videoGateActive({ NODE_ENV: 'development' }), false);
  assert.equal(videoGateActive({}), false);
});

test('freshness window: default 24h clamped to 1..720', () => {
  assert.equal(videoFreshHours({}), 24);
  assert.equal(videoFreshHours({ ACMS_VERIFICATION_VIDEO_FRESH_HOURS: '48' }), 48);
  assert.equal(videoFreshHours({ ACMS_VERIFICATION_VIDEO_FRESH_HOURS: '0' }), 24);
  assert.equal(videoFreshHours({ ACMS_VERIFICATION_VIDEO_FRESH_HOURS: '9999' }), 720);
  assert.equal(videoFreshHours({ ACMS_VERIFICATION_VIDEO_FRESH_HOURS: 'abc' }), 24);
});

test('missing evidence blocks submission (direct submit without video)', async () => {
  const v = await gate(null);
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'MISSING');
});

test('fresh in-window probed video passes', async () => {
  assert.equal((await gate(fresh(20))).ok, true);
  assert.equal((await gate(fresh(25))).ok, true);
  assert.equal((await gate(fresh(22.5))).ok, true);
});

test('out-of-window probed duration blocks with DURATION', async () => {
  for (const sec of [5, 19.4, 25.6, 60]) {
    const v = await gate(fresh(sec));
    assert.equal(v.ok, false, `${sec}s`);
    if (!v.ok) assert.equal(v.reason, 'DURATION', `${sec}s`);
  }
});

test('legacy evidence without probed actualDurationSec never passes', async () => {
  const v = await gate({ at: new Date(NOW), actualDurationSec: null, scan: 'CLEAN' });
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'DURATION');
});

test('stale evidence blocks with STALE; configured window extends it', async () => {
  const stale = await gate(fresh(22, 25));
  assert.equal(stale.ok, false);
  if (!stale.ok) assert.equal(stale.reason, 'STALE');
  const extended = await gate(fresh(22, 25), { ACMS_VERIFICATION_VIDEO_FRESH_HOURS: '48' });
  assert.equal(extended.ok, true);
});

test('infected or scan-error evidence blocks with SCAN', async () => {
  for (const scan of ['INFECTED', 'ERROR']) {
    const v = await gate(fresh(22, 1, scan));
    assert.equal(v.ok, false, scan);
    if (!v.ok) assert.equal(v.reason, 'SCAN', scan);
  }
});

test('evidence lookup failure fails closed as MISSING', async () => {
  const v = await checkVerificationVideoGate('citizen-1', {
    now: NOW,
    findLatest: async () => { throw new Error('db down'); },
  });
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'MISSING');
});
