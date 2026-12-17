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
if (process.env.ACMS_REQUIRE_VERIFICATION_VIDEO !== '1') {
  throw new Error('ACMS_REQUIRE_VERIFICATION_VIDEO=1 is mandatory in production; citizen submissions require a server-probed verification video (actual duration 20–25 seconds).');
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
if (!cronSecret || Buffer.byteLength(cronSecret, 'utf8') < 24 || isPlaceholder(cronSecret)) {
  throw new Error('CRON_SECRET must be set (at least 24 bytes) in production; cron routes and detailed health checks fail closed without it.');
}
const mobilePepper = process.env.MOBILE_TOKEN_PEPPER || '';
if (!mobilePepper || Buffer.byteLength(mobilePepper, 'utf8') < 32 || isPlaceholder(mobilePepper)) {
  throw new Error('MOBILE_TOKEN_PEPPER must be set (at least 32 bytes) in production; mobile token hashing fails closed without it.');
}
if (String(process.env.NEXT_PUBLIC_DEMO_MODE || '').toLowerCase() === 'true') {
  throw new Error('NEXT_PUBLIC_DEMO_MODE must be disabled in production.');
}
const paymentMode = String(process.env.PAYMENT_MODE || '').trim().toUpperCase();
if (paymentMode && !['OFF', 'MANUAL', 'GATEWAY', 'BOTH'].includes(paymentMode)) {
  throw new Error('PAYMENT_MODE must be OFF, MANUAL, GATEWAY, or BOTH in production (DEMO is never allowed).');
}
if (String(process.env.ACMS_ALLOW_LEGACY_ANON_PAYMENT || '').toLowerCase() === 'true') {
  throw new Error('ACMS_ALLOW_LEGACY_ANON_PAYMENT must be disabled in production; it only exists for pre-production legacy migration windows.');
}
if (process.env.WEBAUTHN_ORIGIN && process.env.WEBAUTHN_ORIGIN !== parsedAppUrl.origin) {
  throw new Error('WEBAUTHN_ORIGIN must match the APP_URL origin in production.');
}
if (process.env.WEBAUTHN_RP_ID && process.env.WEBAUTHN_RP_ID !== parsedAppUrl.hostname) {
  throw new Error('WEBAUTHN_RP_ID must match the APP_URL hostname in production.');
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
// Optional private OCR service: if configured it must be authenticated, timeout-bounded,
// and HTTP only via the explicit private-network opt-in (compose network, never public).
const ocrUrl = String(process.env.ACMS_OCR_URL || '').trim();
if (ocrUrl) {
  let parsed;
  try { parsed = new URL(ocrUrl); } catch { throw new Error('ACMS_OCR_URL must be an absolute URL when set.'); }
  if (parsed.username || parsed.password) throw new Error('ACMS_OCR_URL must not contain credentials.');
  if (parsed.protocol === 'http:' && process.env.ACMS_OCR_ALLOW_HTTP !== '1') {
    throw new Error('ACMS_OCR_URL over HTTP requires ACMS_OCR_ALLOW_HTTP=1 (private compose network only) in production.');
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) throw new Error('ACMS_OCR_URL must use https (or http with ACMS_OCR_ALLOW_HTTP=1).');
  const ocrToken = String(process.env.ACMS_OCR_TOKEN || '');
  if (!ocrToken || Buffer.byteLength(ocrToken, 'utf8') < 16 || isPlaceholder(ocrToken)) {
    throw new Error('ACMS_OCR_TOKEN must be set (at least 16 bytes) when ACMS_OCR_URL is configured.');
  }
}
if (process.env.ACMS_OCR_TIMEOUT_MS) {
  const t = Number(process.env.ACMS_OCR_TIMEOUT_MS);
  if (!Number.isInteger(t) || t < 5000 || t > 150000) throw new Error('ACMS_OCR_TIMEOUT_MS must be an integer between 5000 and 150000.');
}
const ocrMin = process.env.ACMS_OCR_MIN_CONFIDENCE ? Number(process.env.ACMS_OCR_MIN_CONFIDENCE) : 0.55;
const ocrCritical = process.env.ACMS_OCR_CRITICAL_CONFIDENCE ? Number(process.env.ACMS_OCR_CRITICAL_CONFIDENCE) : 0.75;
if (!(ocrMin >= 0 && ocrMin <= 1)) throw new Error('ACMS_OCR_MIN_CONFIDENCE must be between 0 and 1.');
if (!(ocrCritical >= ocrMin && ocrCritical <= 1)) throw new Error('ACMS_OCR_CRITICAL_CONFIDENCE must be between ACMS_OCR_MIN_CONFIDENCE and 1.');
console.log('Production environment validation passed.');
