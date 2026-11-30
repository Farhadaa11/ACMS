export function classifyAuthFailure(status: number, json: unknown): 'MOBILE_AUTH_API_NOT_IMPLEMENTED' | 'INVALID_CREDENTIALS' | 'ACCOUNT_LOCKED' | 'RATE_LIMITED' | 'ROLE_NOT_ALLOWED' | 'MFA_INVALID' | 'MFA_CHALLENGE_EXPIRED' | 'SERVER_ERROR';
export function parseLoginResponse(json: unknown): { kind: 'tokens' } | { kind: 'mfa'; challengeId: string } | { kind: 'invalid' };
export function validateMfaCode(value: unknown): { ok: true; code: string } | { ok: false };
