/** Runtime contract for native auth token pairs. No format assumptions (JWT is not required). */
const MAX_TOKEN_LENGTH = 8192;
const hasUnsafeTokenCharacters = (value) => /[\u0000-\u001f\u007f]/.test(value);
export function validateTokenPair(accessToken, refreshToken) {
  for (const [name, value] of [['accessToken', accessToken], ['refreshToken', refreshToken]]) {
    if (typeof value !== 'string' || value.trim().length === 0) return { ok: false, code: `${name.toUpperCase()}_EMPTY` };
    if (value.length > MAX_TOKEN_LENGTH) return { ok: false, code: `${name.toUpperCase()}_TOO_LONG` };
    if (hasUnsafeTokenCharacters(value)) return { ok: false, code: `${name.toUpperCase()}_CONTROL_CHARACTERS` };
  }
  if (accessToken === refreshToken) return { ok: false, code: 'TOKENS_MUST_BE_DISTINCT' };
  return { ok: true };
}
export function validateAuthResult(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, code: 'AUTH_RESULT_INVALID' };
  const pair = validateTokenPair(value.accessToken, value.refreshToken);
  if (!pair.ok) return pair;
  if (!Number.isSafeInteger(value.expiresIn) || value.expiresIn <= 0 || value.expiresIn > 31_536_000) {
    return { ok: false, code: 'EXPIRES_IN_INVALID' };
  }
  return { ok: true };
}
