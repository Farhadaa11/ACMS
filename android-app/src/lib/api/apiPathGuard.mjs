/** Validate an API path as an origin-relative path; reject traversal and double encoding. */
export function safeApiPath(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
    throw new Error('API path must be origin-relative');
  }
  if (/%2f|%5c/i.test(path)) throw new Error('Invalid API path encoding');
  let decoded;
  try { decoded = decodeURIComponent(path); } catch { throw new Error('Invalid API path encoding'); }
  // Reject residual percent escapes to avoid downstream double-decoding surprises.
  if (decoded.includes('%') || decoded.includes('\\')) throw new Error('Invalid API path encoding');
  const pathname = decoded.split(/[?#]/, 1)[0];
  if (pathname.split('/').some(segment => segment === '.' || segment === '..')) throw new Error('Invalid API path segments');
  const parsed = new URL(path, 'https://acms.invalid');
  if (parsed.origin !== 'https://acms.invalid') throw new Error('Invalid API path');
  return path;
}
