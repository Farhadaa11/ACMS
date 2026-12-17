export type SecurityHeaderOptions = { production: boolean; preview: boolean; privatePath: boolean };

/** Headers that are safe to apply globally without changing application routing. */
export function securityHeaders(o: SecurityHeaderOptions): Record<string,string> {
  const h: Record<string,string> = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': o.preview ? 'SAMEORIGIN' : 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': o.privatePath ? 'same-origin' : 'same-site',
    'Origin-Agent-Cluster': '?1',
    'X-DNS-Prefetch-Control': 'off',
    'X-Permitted-Cross-Domain-Policies': 'none',
  };
  if (o.production) h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  if (o.privatePath) h['Cache-Control'] = 'private, no-store, max-age=0, must-revalidate';
  return h;
}
