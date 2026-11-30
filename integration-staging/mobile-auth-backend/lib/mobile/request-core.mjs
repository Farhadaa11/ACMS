/** Pure request boundary for mobile-auth endpoints. Rejects non-JSON, oversized and malformed bodies. */
export const MOBILE_AUTH_MAX_BODY_BYTES = 4096;

export function parseMobileAuthBody(raw, contentType, maxBytes = MOBILE_AUTH_MAX_BODY_BYTES) {
  if (typeof raw !== 'string') return { ok: false, status: 400, code: 'BAD_REQUEST' };
  if (Buffer.byteLength(raw, 'utf8') > maxBytes) return { ok: false, status: 413, code: 'BODY_TOO_LARGE' };
  if (typeof contentType !== 'string' || !/^application\/json(?:\s*;|\s*$)/i.test(contentType)) {
    return { ok: false, status: 415, code: 'JSON_REQUIRED' };
  }
  let value;
  try { value = JSON.parse(raw); } catch { return { ok: false, status: 400, code: 'BAD_REQUEST' }; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, status: 400, code: 'BAD_REQUEST' };
  return { ok: true, body: value };
}

export function mobileAuthError(status, code, requestId) {
  const messages = {
    BAD_REQUEST: 'Invalid request.', BODY_TOO_LARGE: 'Request body too large.', JSON_REQUIRED: 'JSON content type required.',
    SERVICE_UNAVAILABLE: 'Authentication service unavailable.',
  };
  return { status, body: { error: messages[code] ?? 'Request failed.', code, requestId } };
}
