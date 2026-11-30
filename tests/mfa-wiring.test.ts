import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'fs';
import path from 'path';

// آزمون ایستا: نبود پایگاه‌دادهٔ واقعی در این محیط، پس فقط «سیم‌کشی امنیتی» را در کد تضمین می‌کنیم (نه رفتار روی PG).
const read = (p: string) => readFileSync(path.resolve(__dirname, '..', p), 'utf8');

test('MFA: هر دو schema اصلی ستون‌های MFA را دارند', () => {
  for (const f of ['prisma/schema.prisma', 'prisma/schema.postgres.prisma']) {
    const s = read(f);
    for (const col of ['mfaSecret String?', 'mfaEnabledAt DateTime?', 'mfaLastStep Int?', 'mfaRecovery String @default("[]")']) {
      assert.ok(s.includes(col), `${f}: ${col}`);
    }
  }
});

test('MFA: generated SQLite source schema retains MFA fields for complete data migration', () => {
  const source = read('prisma/schema.sqlite-source.prisma');
  for (const col of ['mfaSecret String?', 'mfaEnabledAt DateTime?', 'mfaLastStep Int?', 'mfaRecovery String @default(\"[]\")']) assert.ok(source.includes(col), col);
});

test('MFA: afterFactors پیش از چهره/نشست MFA را می‌سنجد و فقط با mfaDone رد می‌شود', () => {
  const s = read('lib/login-flow.ts');
  const mfaAt = s.indexOf('mfaRequirement(');
  assert.ok(mfaAt > 0);
  assert.ok(mfaAt < s.indexOf('faceRequirement(user)'));
  assert.ok(mfaAt < s.indexOf('finishLogin(user,method)'));
  assert.ok(s.includes('mfaDone=false'));
});

test('MFA: هیچ مسیری به‌جز تأیید/ثبت‌نام MFA، mfaDone=true نمی‌فرستد', () => {
  const allowed = new Set(['app/api/auth/mfa/verify/route.ts', 'app/api/auth/mfa/enroll/route.ts']);
  for (const f of ['app/api/auth/login/route.ts', 'app/api/auth/otp/verify/route.ts', ...allowed]) {
    const hasTrue = /afterFactors\([^)]*,\s*true\)/.test(read(f));
    assert.equal(hasTrue, allowed.has(f), f);
  }
});

test('MFA: مسیرهای حساس rate limit دارند و راز در لاگ/audit نمی‌رود', () => {
  for (const f of ['app/api/auth/mfa/verify/route.ts', 'app/api/auth/mfa/enroll/route.ts', 'app/api/account/mfa/disable/route.ts']) {
    assert.ok(read(f).includes('rateLimitShared('), f);
  }
  for (const f of ['lib/mfa.ts', 'app/api/auth/mfa/verify/route.ts', 'app/api/auth/mfa/enroll/route.ts', 'app/api/admin/user-access/mfa-reset/route.ts']) {
    assert.ok(!/console\.(log|error)\([^)]*(secret|recovery|code)/i.test(read(f).replace(/\[mfa-[a-z]+\] unexpected error/g, '')), f);
  }
  assert.ok(read('lib/mfa.ts').includes("sealField(secret, SECRET_CTX)"), 'راز رمزشده ذخیره می‌شود');
});

test('MFA: بازنشانی مدیر فقط SUPER_ADMIN، نه خود و نه مدیر کل دیگر', () => {
  const s = read('app/api/admin/user-access/mfa-reset/route.ts');
  assert.ok(s.includes("actor.role !== 'SUPER_ADMIN'"));
  assert.ok(s.includes('target.id === actor.id'));
  assert.ok(s.includes("target.role === 'SUPER_ADMIN'"));
});
