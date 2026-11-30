

/** Authorization is owned by SecureStore, never by caller-provided headers. */
export function applySecureTokenHeader(headers, accessToken) {
  headers.delete('Authorization');
  if (accessToken == null || accessToken === '') return headers;
  if (typeof accessToken !== 'string' || accessToken.length > 8192 || /[\u0000-\u001f\u007f]/.test(accessToken) || accessToken.trim() === '') {
    throw new Error('INVALID_ACCESS_TOKEN');
  }
  // Pair validation is not possible at request time; validate the access-token shape directly.
  headers.set('Authorization', `Bearer ${accessToken}`);
  return headers;
}


export function resolveRequestTimeout(timeoutMs, fallback = 15000) {
  if (timeoutMs === undefined) return fallback;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 60000) {
    throw new RangeError('REQUEST_TIMEOUT_OUT_OF_RANGE');
  }
  return timeoutMs;
}
