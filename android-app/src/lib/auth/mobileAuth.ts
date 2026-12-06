import { apiUrlForPath } from '../api/origin';
import { validateAuthResult } from './tokenContract.mjs';
import { classifyAuthFailure, parseLoginResponse, validateMfaCode } from './authFlow.mjs';
import { clearTokens, readRefreshToken, saveTokens } from './tokenStore';
import { getAppVersion, getDeviceId, getPlatform } from './deviceId';
import { queryCache } from '../state/cache';

export type MobileAuthResult = { accessToken: string; refreshToken: string; expiresIn: number };
export type MobileAuthCode = 'MOBILE_AUTH_API_NOT_IMPLEMENTED' | 'INVALID_CREDENTIALS' | 'ACCOUNT_LOCKED' | 'RATE_LIMITED' | 'MFA_NOT_SUPPORTED' | 'MFA_SETUP_REQUIRED' | 'MFA_DELIVERY_FAILED' | 'ROLE_NOT_ALLOWED' | 'MFA_INVALID' | 'MFA_CHALLENGE_EXPIRED' | 'MFA_CODE_FORMAT' | 'NETWORK' | 'SERVER_ERROR' | 'INVALID_RESPONSE';
export class MobileAuthError extends Error {
  constructor(public code: MobileAuthCode, public status = 0) { super(code); this.name = 'MobileAuthError'; }
}
// Routes follow MOBILE_AUTH_BACKEND_CONTRACT.md. Until the backend ships them, 404/405/501 map to NOT_IMPLEMENTED (fail closed).
const ROUTES = { login: '/api/mobile/auth/login', refresh: '/api/mobile/auth/refresh', mfaVerify: '/api/mobile/auth/mfa/verify', logout: '/api/mobile/auth/logout', faceComplete: '/api/mobile/auth/face-complete' } as const;

async function post(path: string, body: unknown): Promise<{ status: number; json: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    // No bearer header and no cookies: credentials/refresh token travel only in the JSON body over HTTPS.
    const res = await fetch(apiUrlForPath(path), {
      method: 'POST', credentials: 'omit', signal: controller.signal,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-ACMS-Channel': 'mobile' },
      body: JSON.stringify(body),
    });
    const json = (res.headers.get('content-type') || '').includes('application/json') ? await res.json().catch(() => null) : null;
    return { status: res.status, json };
  } catch { throw new MobileAuthError('NETWORK'); } finally { clearTimeout(timer); }
}
function failFor(status: number, json?: unknown): MobileAuthError {
  return new MobileAuthError(classifyAuthFailure(status, json) as MobileAuthCode, status);
}
function parseResult(json: any): MobileAuthResult {
  const check = validateAuthResult(json);
  if (!check.ok) throw new MobileAuthError('INVALID_RESPONSE');
  return { accessToken: json.accessToken, refreshToken: json.refreshToken, expiresIn: json.expiresIn };
}
export type LoginOutcome = { kind: 'signed-in' } | { kind: 'mfa'; challengeId: string } | { kind: 'face-required'; challengeId: string; steps: string[]; voiceCode: string; expiresAt: string };
/** Authenticates. Tokens are stored only after the server response validates; an MFA challenge stores nothing. */
export async function mobileLogin(username: string, password: string): Promise<LoginOutcome> {
  const deviceId = await getDeviceId();
  const { status, json } = await post(ROUTES.login, { username: username.trim(), password, deviceId, platform: getPlatform(), appVersion: getAppVersion() });
  if (status < 200 || status >= 300) throw failFor(status, json);
  const outcome = parseLoginResponse(json);
  if (outcome.kind === 'mfa') return { kind: 'mfa', challengeId: outcome.challengeId };
  if (outcome.kind === 'face-required') return { kind: 'face-required', challengeId: outcome.challengeId, steps: outcome.steps ?? [], voiceCode: outcome.voiceCode ?? '', expiresAt: outcome.expiresAt ?? '' };
  if (outcome.kind !== 'tokens') throw new MobileAuthError('INVALID_RESPONSE');
  const result = parseResult(json);
  await saveTokens(result.accessToken, result.refreshToken);
  return { kind: 'signed-in' };
}
/** Completes a login that returned an MFA challenge. */
export async function mobileMfaVerify(challengeId: string, code: string): Promise<void> {
  const checked = validateMfaCode(code);
  if (!checked.ok) throw new MobileAuthError('MFA_CODE_FORMAT');
  const { status, json } = await post(ROUTES.mfaVerify, { challengeId, code: checked.code });
  if (status < 200 || status >= 300) throw failFor(status, json);
  const result = parseResult(json);
  await saveTokens(result.accessToken, result.refreshToken);
}

/** Completes face verification for mobile login and issues tokens on ACCEPT. */
export async function mobileFaceComplete(challengeId: string): Promise<{ ok: boolean; review?: boolean; role?: string; accessToken?: string; refreshToken?: string; expiresIn?: number }> {
  const { status, json } = await post(ROUTES.faceComplete, { challengeId });
  if (status < 200 || status >= 300) throw failFor(status, json);
  if (json.ok && json.review) return { ok: true, review: true, role: json.role };
  if (json.ok && json.accessToken && json.refreshToken) {
    await saveTokens(json.accessToken, json.refreshToken);
    return { ok: true, accessToken: json.accessToken, refreshToken: json.refreshToken, expiresIn: json.expiresIn };
  }
  throw new MobileAuthError('INVALID_RESPONSE', status);
}
let inflight: Promise<boolean> | null = null;
/** Single-flight refresh with rotation; clears the session if the server rejects the refresh token. */
export function refreshSession(): Promise<boolean> {
  inflight ??= (async () => {
    const refreshToken = await readRefreshToken();
    if (!refreshToken) return false;
    try {
      const { status, json } = await post(ROUTES.refresh, { refreshToken });
      if (status === 401 || status === 403) { await clearTokens(); return false; }
      if (status < 200 || status >= 300) return false;
      const r = parseResult(json); await saveTokens(r.accessToken, r.refreshToken); return true;
    } catch { return false; }
  })().finally(() => { inflight = null; });
  return inflight;
}
/** Revokes server-side, then always attempts local cleanup. serverRevoked=false must be shown to the user, not hidden. */
export async function mobileLogout(): Promise<{ serverRevoked: boolean }> {
  let serverRevoked = false;
  try {
    const refreshToken = await readRefreshToken();
    if (!refreshToken) serverRevoked = true;
    else { const { status } = await post(ROUTES.logout, { refreshToken }); serverRevoked = status >= 200 && status < 300; }
  } catch { serverRevoked = false; }
  queryCache.clear(); // no cached data of the previous citizen may survive logout
  await clearTokens();
  return { serverRevoked };
}
export const hasStoredSession = async () => !!(await readRefreshToken().catch(() => null));
