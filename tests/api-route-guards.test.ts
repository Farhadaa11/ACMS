// Stage 2 — static inventory guard (NOT a runtime authz test).
// Fails when a new API route has no recognizable auth guard and is not in the documented public allowlist,
// and when a public mutating route lacks a rate limit. HTTP-level 401/403 tests still require a running app + DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '..');
const GUARD = /requirePerm|actor\(|getSession|requireRole|accessibleRequest|requestScope|hasPerm|requireAfghanCitizen|requirePortal|portalGuard|requireStaff|requireAdmin|bearerMatches|CRON_SECRET|authDevice|runMobileRoute/;

// Public by design (pre-auth, token-protected, or public read). Reason noted per entry.
const PUBLIC: Record<string, string> = {
  'app/api/announcements/route.ts': 'public GET',
  'app/api/rate/route.ts': 'public GET exchange rate',
  'app/api/theme/route.ts': 'public GET',
  'app/api/tariffs/route.ts': 'public GET (read scope guarded by tariff-read-scope tests)',
  'app/api/seo/redirect/route.ts': 'internal lookup for middleware; targets validated on admin write',
  'app/api/media/[id]/route.ts': 'public media by unguessable id',
  'app/api/track/route.ts': 'tracking-code lookup, rate-limited, name masked',
  'app/api/complaints/route.ts': 'public complaint form, rate-limited, zod-parsed body',
  'app/api/pay/callback/route.ts': 'gateway callback; authenticity + inquiry + txId uniqueness',
  'app/api/verify/route.ts': 'public e-sign token verification; signature-checked, rate-limited, returns minimal fields',
  'app/api/auth/login/route.ts': 'pre-auth',
  'app/api/auth/register/route.ts': 'pre-auth',
  'app/api/auth/otp/verify/route.ts': 'pre-auth',
  'app/api/auth/mfa/verify/route.ts': 'pre-auth, step token',
  'app/api/auth/face/challenge/route.ts': 'pre-auth, challenge session',
  'app/api/auth/face/defer/route.ts': 'pre-auth, challenge session',
  'app/api/auth/face/step/route.ts': 'pre-auth, challenge session',
  'app/api/auth/face/verify/route.ts': 'pre-auth, challenge session',
  'app/api/auth/password-recovery/start/route.ts': 'pre-auth, rate-limited recovery challenge',
  'app/api/auth/password-recovery/verify/route.ts': 'pre-auth, rate-limited recovery verification',
  'app/api/auth/password-recovery/reset/route.ts': 'pre-auth, single-use recovery proof',
  'app/api/auth/email/verify/route.ts': 'pre-auth, rate-limited email code challenge',
  'app/api/auth/email/resend/route.ts': 'pre-auth, rate-limited email resend challenge',
  'app/api/auth/webauthn/authenticate/start/route.ts': 'pre-auth, WebAuthn challenge',
  'app/api/auth/webauthn/authenticate/finish/route.ts': 'pre-auth, WebAuthn assertion finish',
  'app/api/mobile/health/route.ts': 'public health probe; returns no internal details',
  'app/api/consulates/route.ts': 'public GET of active consular offices (name/city/address/services) for the citizen office picker; submission re-validates eligibility server-side',
};
const PUBLIC_MUTATING_NEEDS_RATELIMIT = Object.keys(PUBLIC).filter(f => !/\/(announcements|rate|theme|tariffs|seo\/redirect|media\/\[id\]|mobile\/health|consulates)\//.test(f.replace('route.ts', '/')) );

function routes(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) routes(p, out); else if (e.name === 'route.ts') out.push(p);
  }
  return out;
}
const all = routes(path.join(root, 'app/api')).map(p => path.relative(root, p).split(path.sep).join('/')).sort();

test('every API route has a recognizable guard or is in the documented public allowlist', () => {
  const unguarded = all.filter(f => !GUARD.test(fs.readFileSync(path.join(root, f), 'utf8')) && !(f in PUBLIC));
  assert.deepEqual(unguarded, []);
});
test('public allowlist has no stale entries', () => {
  assert.deepEqual(Object.keys(PUBLIC).filter(f => !all.includes(f)), []);
});
test('public mutating routes are rate-limited', () => {
  const missing = PUBLIC_MUTATING_NEEDS_RATELIMIT.filter(f => !/rateLimit/.test(fs.readFileSync(path.join(root, f), 'utf8')));
  assert.deepEqual(missing, []);
});
