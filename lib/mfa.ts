// احراز هویت دومرحله‌ای (TOTP) برای کارکنان: لایهٔ سرویس روی هستهٔ خالص totp-core.
//  - راز TOTP با AES-256-GCM (field-crypto) ذخیره می‌شود و هرگز در پاسخ API تکرار نمی‌شود.
//  - بین «رمز درست» و «کد TOTP» هیچ نشستی ساخته نمی‌شود؛ فقط یک توکن کوتاه‌عمر و امضاشده (با کلید جدا از نشست).
//  - کد پذیرفته‌شده یک‌بارمصرف است (mfaLastStep با به‌روزرسانی شرطی)، پس رقابت هم‌زمان کد را دوبار نمی‌پذیرد.
import {createHmac, hkdfSync} from 'crypto';
import {SignJWT, jwtVerify} from 'jose';
import {db} from './db';
import {sealField, openField} from './field-crypto';
import {
  generateSecret, otpauthUri, verifyTotp, generateRecoveryCodes, hashRecoveryCode,
  findRecoveryCode, looksLikeRecoveryCode,
} from './totp-core';

export type MfaMode = 'off' | 'optional' | 'required';
/** off/optional: فقط کسانی که ثبت‌نام کرده‌اند؛ required: همهٔ کارکنان (غیرشهروند) باید ثبت‌نام کنند. */
export const mfaMode = (): MfaMode => {
  const v = process.env.MFA_STAFF_MODE;
  return v === 'optional' || v === 'required' ? v : 'off';
};

export const isStaffRole = (role: string): boolean => role !== 'CITIZEN';

const SECRET_CTX = 'User.mfaSecret';
const CHALLENGE_TTL_S = 5 * 60;
const ENROLL_TTL_S = 10 * 60;

type MfaUserFields = {id: string; role: string; mfaSecret: string | null; mfaEnabledAt: Date | null};

/** ENABLED: باید کد وارد کند؛ ENROLL: الزام فعال ولی هنوز ثبت‌نام نکرده؛ NONE: لازم نیست. */
export function mfaRequirement(user: Pick<MfaUserFields, 'role' | 'mfaEnabledAt'>): 'VERIFY' | 'ENROLL' | 'NONE' {
  if (!isStaffRole(user.role)) return 'NONE';
  if (user.mfaEnabledAt) return 'VERIFY'; // پس از ثبت‌نام، خاموش‌کردن متغیر محیطی آن را دور نمی‌زند
  return mfaMode() === 'required' ? 'ENROLL' : 'NONE';
}

// ---- توکن‌های مرحله‌ای ----
function signingKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) throw new Error('AUTH_SECRET is missing or shorter than 32 bytes.');
  return new Uint8Array(hkdfSync('sha256', secret, Buffer.alloc(0), 'acms/mfa/challenge/v1', 32));
}
const recoveryKey = (): string => {
  const secret = process.env.AUTH_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) throw new Error('AUTH_SECRET is missing or shorter than 32 bytes.');
  return createHmac('sha256', secret).update('acms/mfa/recovery-key/v1').digest('hex');
};

export type StepKind = 'mfa' | 'mfa-enroll';
export async function signStepToken(kind: StepKind, userId: string, method: string): Promise<string> {
  return new SignJWT({typ: kind, m: method})
    .setProtectedHeader({alg: 'HS256'})
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${kind === 'mfa' ? CHALLENGE_TTL_S : ENROLL_TTL_S}s`)
    .sign(signingKey());
}

export async function readStepToken(token: unknown, kind: StepKind): Promise<{userId: string; method: string} | null> {
  if (typeof token !== 'string' || token.length > 2000) return null;
  try {
    const {payload} = await jwtVerify(token, signingKey(), {algorithms: ['HS256']});
    if (payload.typ !== kind || typeof payload.sub !== 'string' || typeof payload.m !== 'string') return null;
    return {userId: payload.sub, method: payload.m};
  } catch {
    return null;
  }
}

// ---- ثبت‌نام ----
/** راز تازه می‌سازد و «در انتظار تأیید» ذخیره می‌کند. اگر MFA از قبل فعال است، رد می‌شود (ابتدا باید غیرفعال شود). */
export async function beginEnrollment(userId: string, account: string): Promise<{secret: string; uri: string} | null> {
  const secret = generateSecret();
  const res = await db.user.updateMany({
    where: {id: userId, mfaEnabledAt: null},
    data: {mfaSecret: sealField(secret, SECRET_CTX), mfaLastStep: null, mfaRecovery: '[]'},
  });
  return res.count === 1 ? {secret, uri: otpauthUri(secret, account)} : null;
}

/** کد اول را با راز در انتظار تأیید می‌سنجد؛ در صورت موفقیت MFA فعال می‌شود و کدهای بازیابی (فقط همین‌جا، یک‌بار) برمی‌گردد. */
export async function confirmEnrollment(userId: string, code: unknown): Promise<{recoveryCodes: string[]} | null> {
  const u = await db.user.findUnique({where: {id: userId}, select: {mfaSecret: true, mfaEnabledAt: true}});
  if (!u?.mfaSecret || u.mfaEnabledAt) return null;
  const step = verifyTotp(openField(u.mfaSecret, SECRET_CTX), code);
  if (step === null) return null;
  const codes = generateRecoveryCodes();
  const key = recoveryKey();
  const res = await db.user.updateMany({
    where: {id: userId, mfaEnabledAt: null},
    data: {mfaEnabledAt: new Date(), mfaLastStep: step, mfaRecovery: JSON.stringify(codes.map((c) => hashRecoveryCode(c, key)))},
  });
  return res.count === 1 ? {recoveryCodes: codes} : null;
}

// ---- تأیید هنگام ورود ----
export type MfaCheck = {ok: true; usedRecovery: boolean; recoveryLeft: number} | {ok: false};

/** کد TOTP یا کد بازیابی. هر دو یک‌بارمصرف‌اند و مصرف آن‌ها اتمیک است. */
export async function checkMfaCode(userId: string, codeInput: unknown): Promise<MfaCheck> {
  const u = await db.user.findUnique({
    where: {id: userId},
    select: {mfaSecret: true, mfaEnabledAt: true, mfaLastStep: true, mfaRecovery: true},
  });
  if (!u?.mfaSecret || !u.mfaEnabledAt) return {ok: false};

  if (looksLikeRecoveryCode(codeInput)) {
    const hashes = parseHashes(u.mfaRecovery);
    const idx = findRecoveryCode(hashes, codeInput, recoveryKey());
    if (idx < 0) return {ok: false};
    const rest = hashes.filter((_, i) => i !== idx);
    // شرط روی مقدار قبلی: دو درخواست هم‌زمان با یک کد بازیابی، فقط یکی موفق می‌شود.
    const res = await db.user.updateMany({where: {id: userId, mfaRecovery: u.mfaRecovery}, data: {mfaRecovery: JSON.stringify(rest)}});
    return res.count === 1 ? {ok: true, usedRecovery: true, recoveryLeft: rest.length} : {ok: false};
  }

  const step = verifyTotp(openField(u.mfaSecret, SECRET_CTX), codeInput, Date.now(), u.mfaLastStep);
  if (step === null) return {ok: false};
  const res = await db.user.updateMany({
    where: {id: userId, OR: [{mfaLastStep: null}, {mfaLastStep: {lt: step}}]},
    data: {mfaLastStep: step},
  });
  return res.count === 1 ? {ok: true, usedRecovery: false, recoveryLeft: parseHashes(u.mfaRecovery).length} : {ok: false};
}

function parseHashes(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** پاک‌کردن MFA (غیرفعال‌سازی توسط خود کاربر یا بازنشانی توسط مدیر کل) و باطل‌کردن همهٔ نشست‌ها. */
export const clearMfaData = {mfaSecret: null, mfaEnabledAt: null, mfaLastStep: null, mfaRecovery: '[]'} as const;
export async function resetMfa(userId: string, client: any = db): Promise<void> {
  await client.user.update({where: {id: userId}, data: {...clearMfaData, sessionVersion: {increment: 1}}});
}

