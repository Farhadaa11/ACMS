/** Device id contract. Must match the server's DEVICE_ID rule: /^[A-Za-z0-9_-]{22,64}$/. */
export const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{22,64}$/;
/** @param {unknown} v @returns {v is string} */
export const isValidDeviceId = (v) => typeof v === 'string' && DEVICE_ID_PATTERN.test(v);
/** 16 random bytes -> 32 hex chars (128 bits). Throws if the entropy source returned the wrong length. */
export function deviceIdFromBytes(bytes) {
  if (!bytes || bytes.length !== 16) throw new Error('DEVICE_ID_BAD_ENTROPY');
  return Array.from(bytes, (b) => (b & 255).toString(16).padStart(2, '0')).join('');
}
/** Only the two platforms the server should see; anything else is sent as 'unknown'. */
export const normalizePlatform = (os) => (os === 'android' || os === 'ios' ? os : 'unknown');
