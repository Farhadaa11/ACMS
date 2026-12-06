import {createHash, createHmac, randomBytes, randomInt} from 'crypto';
import {normalizeOtp} from './notifications/messenger-core';

export const RECOVERY_OTP_PURPOSE = 'PASSWORD_RECOVERY';
export const RECOVERY_TOKEN_PURPOSE = 'PASSWORD_RECOVERY_RESET_TOKEN';
export const RECOVERY_OTP_TTL_MS = 5 * 60_000;
export const RECOVERY_TOKEN_TTL_MS = 10 * 60_000;
export const RECOVERY_MAX_ATTEMPTS = 5;
export const RECOVERY_REQUEST_LIMIT = {max: 3, windowMs: 10 * 60_000};
export const RECOVERY_GENERIC_MESSAGE = 'اگر حساب و اطلاعات تماس تأییدشده با این اطلاعات وجود داشته باشد، کد بازیابی ارسال می‌شود.';

export const normalizeIdentifier = (value: unknown) => String(value ?? '').trim().toLowerCase().slice(0, 128);
export const identifierHash = (value: string) => createHash('sha256').update('acms-recovery-identifier:v1:').update(value).digest('hex');
export const generateRecoveryCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
export const generateRecoveryToken = () => randomBytes(32).toString('base64url');
export const recoveryHash = (value: string, purpose: string, pepper: string) => createHmac('sha256', pepper).update(`${purpose}:${value}`).digest('hex');
export const contactHash = (contact: string, pepper: string) => createHmac('sha256', pepper).update(`ACMS_CONTACT:v1:${String(contact).trim().toLowerCase()}`).digest('hex');
export const normalizeRecoveryCode = (value: unknown) => normalizeOtp(String(value ?? '')).slice(0, 6);
export const maskEmail = (email: string) => {
  const [local, domain] = String(email).split('@');
  if (!local || !domain) return '***';
  const keep = local.length > 2 ? 1 : 0;
  return `${local.slice(0, keep)}${'*'.repeat(Math.max(3, local.length - keep))}@${domain}`;
};
export const maskPhone = (phone: string) => {
  const s = String(phone).replace(/\D/g, '');
  return s.length < 6 ? '***' : `${s.slice(0, 3)}${'*'.repeat(Math.max(3, s.length - 5))}${s.slice(-2)}`;
};
export function validNewPassword(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 10 || value.length > 72 || Buffer.byteLength(value, 'utf8') > 72) return false;
  return /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9]/.test(value);
}
