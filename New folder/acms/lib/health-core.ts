// بدنهٔ /api/health: عمومی فقط وضعیت کلی؛ جزئیات (نام چک‌ها، uptime، latency) فقط با Bearer معتبر.
export type HealthInput = { checks: Record<string, boolean>; latencyMs: number; uptimeSeconds: number; now: Date; detailed: boolean };
export function healthBody(i: HealthInput) {
  const ok = Object.values(i.checks).every(Boolean);
  const status = ok ? 'ok' : 'degraded';
  if (!i.detailed) return { ok, httpStatus: ok ? 200 : 503, body: { status, service: 'ACMS' } as Record<string, unknown> };
  return { ok, httpStatus: ok ? 200 : 503, body: { status, service: 'ACMS', timestamp: i.now.toISOString(), uptimeSeconds: i.uptimeSeconds, latencyMs: i.latencyMs, checks: i.checks } as Record<string, unknown> };
}
