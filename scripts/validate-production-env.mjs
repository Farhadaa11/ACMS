if (process.argv.includes('--production')) process.env.NODE_ENV ||= 'production';
import { loadPostgresEnv } from './env-bootstrap.mjs';
loadPostgresEnv();

const production = process.env.NODE_ENV === 'production' || process.argv.includes('--production');
if (!production) process.exit(0);

const isPlaceholder = (value) => /(?:change[_-]?me|replace|your[_-]?(?:secret|token|password|api|domain|host|url)|example|password)/i.test(String(value || ''));

const url = process.env.DATABASE_URL || '';
if (!/^postgres(ql)?:\/\//i.test(url)) {
  throw new Error('Production ACMS requires a PostgreSQL DATABASE_URL.');
}
if (isPlaceholder(url)) {
  throw new Error('DATABASE_URL contains a placeholder credential.');
}
const directUrl = process.env.DIRECT_URL || url;
if (!/^postgres(ql)?:\/\//i.test(directUrl)) {
  throw new Error('Production ACMS requires a PostgreSQL DATABASE_URL; DIRECT_URL is optional and defaults to DATABASE_URL for unpooled PostgreSQL servers.');
}
if (isPlaceholder(directUrl)) {
  throw new Error('DIRECT_URL contains a placeholder credential.');
}
const demo = String(process.env.DEMO_MODE || '').toLowerCase();
if (demo === 'true' || demo === '1') {
  throw new Error('DEMO_MODE must be disabled in production.');
}
if (!process.env.AUTH_SECRET || Buffer.byteLength(process.env.AUTH_SECRET, 'utf8') < 32 || isPlaceholder(process.env.AUTH_SECRET)) {
  throw new Error('AUTH_SECRET must be set and at least 32 bytes in production.');
}
if (!process.env.SESSION_SECRET || Buffer.byteLength(process.env.SESSION_SECRET, 'utf8') < 32 || isPlaceholder(process.env.SESSION_SECRET)) {
  throw new Error('SESSION_SECRET must be set and at least 32 bytes in production.');
}
if (!process.env.DOC_ENC_KEY || Buffer.byteLength(process.env.DOC_ENC_KEY, 'utf8') < 32 || isPlaceholder(process.env.DOC_ENC_KEY)) {
  throw new Error('DOC_ENC_KEY must be set and at least 32 bytes in production.');
}
if (!process.env.BACKUP_ENC_KEY || Buffer.byteLength(process.env.BACKUP_ENC_KEY, 'utf8') < 16 || isPlaceholder(process.env.BACKUP_ENC_KEY)) {
  throw new Error('BACKUP_ENC_KEY must be set to a dedicated secret of at least 16 bytes in production.');
}
if (process.env.REQUIRE_AV !== '1') {
  throw new Error('REQUIRE_AV=1 is mandatory in production; antivirus scanning cannot be disabled.');
}
if (!process.env.CLAMD_HOST || isPlaceholder(process.env.CLAMD_HOST)) {
  throw new Error('CLAMD_HOST must identify the reachable ClamAV daemon in production.');
}
const clamdPort = Number(process.env.CLAMD_PORT || 3310);
if (!Number.isInteger(clamdPort) || clamdPort < 1 || clamdPort > 65535) {
  throw new Error('CLAMD_PORT must be an integer from 1 to 65535.');
}
for (const key of ['ID_ENC_KEY', 'ID_HASH_KEY']) {
  if (!process.env[key] || Buffer.byteLength(process.env[key], 'utf8') < 32 || isPlaceholder(process.env[key])) {
    throw new Error(`${key} must be set and at least 32 bytes in production.`);
  }
}
if (process.env.ID_ENC_KEY === process.env.ID_HASH_KEY) {
  throw new Error('ID_ENC_KEY and ID_HASH_KEY must be independent secrets.');
}
const dedicatedKeys = ['DOC_ENC_KEY', 'BACKUP_ENC_KEY', 'ID_ENC_KEY', 'ID_HASH_KEY'];
for (let i = 0; i < dedicatedKeys.length; i++) {
  for (let j = i + 1; j < dedicatedKeys.length; j++) {
    if (process.env[dedicatedKeys[i]] === process.env[dedicatedKeys[j]]) {
      throw new Error(`${dedicatedKeys[i]} and ${dedicatedKeys[j]} must be independent secrets.`);
    }
  }
}
const appUrl = process.env.APP_URL || '';
if (!appUrl || isPlaceholder(appUrl)) throw new Error('APP_URL must be set to the real public HTTPS origin in production.');
let parsedAppUrl;
try { parsedAppUrl = new URL(appUrl); }
catch { throw new Error('APP_URL must be an absolute HTTPS URL in production.'); }
if (parsedAppUrl.protocol !== 'https:' || !parsedAppUrl.hostname || parsedAppUrl.username || parsedAppUrl.password || parsedAppUrl.search || parsedAppUrl.hash) {
  throw new Error('APP_URL must be an absolute HTTPS URL without credentials, query, or fragment in production.');
}
const cronSecret = process.env.CRON_SECRET || '';
if (cronSecret && (Buffer.byteLength(cronSecret, 'utf8') < 24 || isPlaceholder(cronSecret))) {
  throw new Error('CRON_SECRET must be at least 24 bytes when configured.');
}
const otpMode = String(process.env.OTP_LOGIN_MODE || 'off').toLowerCase();
if (!['off', 'optional', 'required'].includes(otpMode)) {
  throw new Error('OTP_LOGIN_MODE must be off, optional, or required.');
}
if (otpMode !== 'off' && (!process.env.OTP_PEPPER || Buffer.byteLength(process.env.OTP_PEPPER, 'utf8') < 32 || isPlaceholder(process.env.OTP_PEPPER))) {
  throw new Error('OTP_PEPPER must be set and at least 32 bytes when OTP_LOGIN_MODE is enabled.');
}
const emailOtpEnabled = String(process.env.EMAIL_OTP_ENABLED || 'false').toLowerCase() === 'true';
if (emailOtpEnabled && (!process.env.RESEND_API_KEY || !/^re_[A-Za-z0-9_]+$/.test(process.env.RESEND_API_KEY) || !process.env.OTP_EMAIL_FROM || isPlaceholder(process.env.OTP_EMAIL_FROM))) {
  throw new Error('EMAIL_OTP_ENABLED=true requires a valid RESEND_API_KEY and OTP_EMAIL_FROM from a verified Resend sender/domain.');
}
const mfaMode = String(process.env.MFA_STAFF_MODE || 'off').toLowerCase();
if (!['off', 'optional', 'required'].includes(mfaMode)) {
  throw new Error('MFA_STAFF_MODE must be off, optional, or required.');
}
if (mfaMode !== 'off' && (!process.env.ID_ENC_KEY || Buffer.byteLength(process.env.ID_ENC_KEY, 'utf8') < 32)) {
  throw new Error('ID_ENC_KEY (at least 32 bytes) is required to store TOTP secrets when MFA_STAFF_MODE is enabled.');
}
const previousKeys = (process.env.ID_ENC_KEY_PREV || '').split(',').map(v => v.trim()).filter(Boolean);
if (previousKeys.some(key => Buffer.byteLength(key, 'utf8') < 32 || isPlaceholder(key))) {
  throw new Error('Every ID_ENC_KEY_PREV entry must be at least 32 bytes.');
}
if (new Set(previousKeys).size !== previousKeys.length || previousKeys.includes(process.env.ID_ENC_KEY)) {
  throw new Error('ID_ENC_KEY_PREV contains duplicate/current key material.');
}
const sslModes = [new URL(url).searchParams.get('sslmode'), new URL(directUrl).searchParams.get('sslmode')];
if (sslModes.some((mode) => !mode || mode === 'disable')) {
  throw new Error('Production PostgreSQL URLs must explicitly enable TLS with sslmode=require, verify-ca, or verify-full.');
}
if (sslModes.some((mode) => !['require', 'verify-ca', 'verify-full'].includes(mode))) {
  throw new Error('Unsupported production PostgreSQL sslmode. Use require, verify-ca, or verify-full.');
}
console.log('Production environment validation passed.');
