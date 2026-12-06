/** Pure auth-flow rules (no React Native imports) so they are unit-testable. */
import { validateAuthResult } from './tokenContract.mjs';

const CHALLENGE_ID = /^[A-Za-z0-9_-]{8,256}$/;
const MFA_CODE = /^[0-9]{6,8}$/; // assumption: numeric TOTP/OTP, 6-8 digits; confirm with backend owners.

const codeOf = (json) => (json && typeof json === 'object' && typeof json.code === 'string' ? json.code : null);

/** Maps an HTTP status + optional stable server code to an app error code. Unknown ⇒ generic, never leaks detail. */
export function classifyAuthFailure(status, json) {
  const code = codeOf(json);
  if ([404, 405, 501].includes(status)) return 'MOBILE_AUTH_API_NOT_IMPLEMENTED';
  if (status === 423 || code === 'ACCOUNT_LOCKED') return 'ACCOUNT_LOCKED';
  if (status === 429 || code === 'RATE_LIMITED') return 'RATE_LIMITED';
  if (status === 403 && code === 'ROLE_NOT_ALLOWED') return 'ROLE_NOT_ALLOWED';
  if (code === 'MFA_SETUP_REQUIRED') return 'MFA_SETUP_REQUIRED';
  if (code === 'MFA_DELIVERY_FAILED') return 'MFA_DELIVERY_FAILED';
  if (code === 'MFA_CHALLENGE_EXPIRED') return 'MFA_CHALLENGE_EXPIRED';
  if (code === 'MFA_INVALID') return 'MFA_INVALID';
  if ([400, 401, 403].includes(status)) return 'INVALID_CREDENTIALS';
  return 'SERVER_ERROR';
}

/** Login response: tokens, or an MFA challenge with NO tokens, or a face-required challenge with NO tokens. Anything ambiguous is invalid (fail closed). */
export function parseLoginResponse(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return { kind: 'invalid' };
  if (json.faceRequired === true) {
    if ('accessToken' in json || 'refreshToken' in json) return { kind: 'invalid' };
    if (typeof json.challengeId !== 'string' || !CHALLENGE_ID.test(json.challengeId)) return { kind: 'invalid' };
    return {
      kind: 'face-required',
      challengeId: json.challengeId,
      steps: Array.isArray(json.steps) ? json.steps : [],
      voiceCode: typeof json.voiceCode === 'string' ? json.voiceCode : '',
      expiresAt: typeof json.expiresAt === 'string' ? json.expiresAt : '',
    };
  }
  if (json.mfaRequired === true) {
    if ('accessToken' in json || 'refreshToken' in json) return { kind: 'invalid' };
    if (typeof json.challengeId !== 'string' || !CHALLENGE_ID.test(json.challengeId)) return { kind: 'invalid' };
    return { kind: 'mfa', challengeId: json.challengeId };
  }
  if ('mfaRequired' in json && json.mfaRequired !== false) return { kind: 'invalid' };
  return validateAuthResult(json).ok ? { kind: 'tokens' } : { kind: 'invalid' };
}

export function validateMfaCode(value) {
  if (typeof value !== 'string') return { ok: false };
  const code = value.replace(/\s+/g, '');
  return MFA_CODE.test(code) ? { ok: true, code } : { ok: false };
}
