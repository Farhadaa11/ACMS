export const MOBILE_AUTH_MAX_BODY_BYTES: number;
export type MobileAuthBodyResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; status: 400 | 413 | 415; code: 'BAD_REQUEST' | 'BODY_TOO_LARGE' | 'JSON_REQUIRED' };
export function parseMobileAuthBody(raw: unknown, contentType: unknown, maxBytes?: number): MobileAuthBodyResult;
export function mobileAuthError(status: number, code: string, requestId: string): { status: number; body: { error: string; code: string; requestId: string } };
