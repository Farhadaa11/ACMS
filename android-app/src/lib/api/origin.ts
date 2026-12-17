import { safeApiPath } from './apiPathGuard.mjs';
const rawBase = process.env.EXPO_PUBLIC_ACMS_API_URL?.trim();
const baseUrl = rawBase?.replace(/\/$/, '');

export function assertApiOrigin(): void {
  if (!baseUrl) throw new Error('EXPO_PUBLIC_ACMS_API_URL is not configured');
  let parsed: URL;
  try { parsed = new URL(baseUrl); } catch { throw new Error('ACMS API URL is invalid'); }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error('API URL must be a clean origin/base path');
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && __DEV__ && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))) {
    throw new Error('ACMS API must use HTTPS outside local development');
  }
}
/** Build a validated API URL from an origin-relative path. */
export function apiUrlForPath(path: string): string {
  assertApiOrigin();
  return `${baseUrl}${safeApiPath(path)}`;
}

/** URL for the canonical web signup flow, which owns the existing biometric enrollment steps. */
export function signupUrl(): string {
  assertApiOrigin();
  return `${baseUrl}/signup`;
}

/** URL of the web page that resumes this app's mobile LOGIN face challenge (camera stages run there; tokens are issued by /api/mobile/auth/face-complete afterwards). */
export function faceLoginUrl(p: { challengeId: string; steps: string[]; voiceCode?: string; expiresAt?: string }): string {
  assertApiOrigin();
  const q = new URLSearchParams({ challengeId: p.challengeId, steps: JSON.stringify(p.steps) });
  if (p.voiceCode) q.set('voiceCode', p.voiceCode);
  if (p.expiresAt) q.set('expiresAt', p.expiresAt);
  return `${baseUrl}/face-login?${q.toString()}`;
}
