import { createQueryCache } from './queryCache.mjs';
/** Process-wide cache. Keys are namespaced: 'apps:*', 'account', 'services', 'payments:*'. */
export const queryCache = createQueryCache();
export const QK = {
  account: 'account', messages: 'mobile:messages', services: 'services', apps: (page = 1, q = '') => `apps:${page}:${q}`,
  appsPrefix: 'apps:', paymentConfig: 'payments:config', invoices: (code: string) => `payments:invoices:${code}`, paymentsPrefix: 'payments:',
} as const;
/** After create/update/submit/payment: refresh lists, dashboard counters and payment state. */
export function invalidateAfterApplicationChange(): void {
  queryCache.invalidate(QK.appsPrefix); queryCache.invalidate(QK.account); queryCache.invalidate(QK.paymentsPrefix);
}
