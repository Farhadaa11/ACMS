/**
 * Service availability + consular routing decisions (pure, testable).
 * Persistence and authorization live in the API routes; this module only
 * decides WHAT is effective/eligible/where a submission is processed.
 *
 * Availability semantics (deterministic, no cron needed):
 *   effectiveActive = manual `active`
 *     AND (activateAt is null OR now >= activateAt)
 *     AND (deactivateAt is null OR now <  deactivateAt)
 * So "scheduled activation" = active=true with a future activateAt, and
 * "scheduled deactivation" = active=true with a future deactivateAt.
 * A manual bulk toggle clears the opposite schedule bound (see applyBulkFields).
 */

export interface ServiceAvailabilityFields {
  active: boolean;
  unavailableMessage?: string | null;
  activateAt?: Date | string | null;
  deactivateAt?: Date | string | null;
  centralized?: boolean | null;
  centralConsulateId?: string | null;
}

export type AvailabilityReason = 'OK' | 'INACTIVE' | 'NOT_YET_ACTIVE' | 'SCHEDULE_ENDED';

function toTime(v: Date | string | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const t = v instanceof Date ? v.getTime() : new Date(v).getTime();
  return Number.isFinite(t) ? t : null;
}

export function availabilityReason(svc: ServiceAvailabilityFields, now: Date = new Date()): AvailabilityReason {
  const t = now.getTime();
  const from = toTime(svc.activateAt);
  if (from !== null && t < from) return 'NOT_YET_ACTIVE';
  const until = toTime(svc.deactivateAt);
  if (until !== null && t >= until) return 'SCHEDULE_ENDED';
  if (!svc.active) return 'INACTIVE';
  return 'OK';
}

export function effectiveActive(svc: ServiceAvailabilityFields, now: Date = new Date()): boolean {
  return availabilityReason(svc, now) === 'OK';
}

export const DEFAULT_UNAVAILABLE_MESSAGE = 'این خدمت در حال حاضر در دسترس نیست.';

/** Citizen-facing message: admin-configured text wins, otherwise a reason-based default. */
export function citizenUnavailableMessage(svc: ServiceAvailabilityFields, now: Date = new Date()): string {
  const custom = (svc.unavailableMessage ?? '').trim();
  if (custom) return custom.slice(0, 500);
  switch (availabilityReason(svc, now)) {
    case 'NOT_YET_ACTIVE': return 'این خدمت هنوز فعال نشده است؛ لطفاً بعداً مراجعه کنید.';
    case 'SCHEDULE_ENDED': return 'این خدمت موقتاً غیرفعال شده است؛ لطفاً بعداً مراجعه کنید.';
    case 'INACTIVE': return DEFAULT_UNAVAILABLE_MESSAGE;
    default: return DEFAULT_UNAVAILABLE_MESSAGE;
  }
}

export const MAX_BULK_SERVICES = 100;

/** Validate/dedupe a bulk service-id selection. */
export function normalizeBulkIds(ids: unknown): { ids: string[] } | { error: string } {
  if (!Array.isArray(ids)) return { error: 'فهرست خدمات نامعتبر است.' };
  const seen = new Set<string>();
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const id = raw.trim();
    if (id) seen.add(id);
  }
  const out = [...seen];
  if (out.length === 0) return { error: 'حداقل یک خدمت انتخاب کنید.' };
  if (out.length > MAX_BULK_SERVICES) return { error: `حداکثر ${MAX_BULK_SERVICES} خدمت را می‌توان یکجا انتخاب کرد.` };
  return { ids: out };
}

export interface BulkAvailabilityChange {
  active: boolean;
  unavailableMessage?: string;
  activateAt?: Date | null;
  deactivateAt?: Date | null;
}

/**
 * Prisma update data for one service from a bulk/single availability change.
 * Manual activation clears a passed deactivateAt; manual deactivation clears a
 * passed activateAt — unless the caller explicitly provides that bound.
 */
export function applyBulkFields(change: BulkAvailabilityChange): Record<string, unknown> {
  const data: Record<string, unknown> = { active: change.active };
  if (change.unavailableMessage !== undefined) data.unavailableMessage = change.unavailableMessage.trim().slice(0, 500);
  if (change.active) {
    data.deactivateAt = change.deactivateAt !== undefined ? change.deactivateAt : null;
    if (change.activateAt !== undefined) data.activateAt = change.activateAt;
  } else {
    data.activateAt = change.activateAt !== undefined ? change.activateAt : null;
    if (change.deactivateAt !== undefined) data.deactivateAt = change.deactivateAt;
  }
  return data;
}

/* ---------------- Consular eligibility + processing resolution ---------------- */

export interface ConsulateLinkLike { consulateId: string; active: boolean }

/** Active link flag for (consulate, service): true/active row, false/inactive row, null/no row. */
export function linkActiveFor(links: ConsulateLinkLike[], consulateId: string): boolean | null {
  const row = links.find((l) => l.consulateId === consulateId);
  return row ? row.active : null;
}

/**
 * A consulate is eligible for a service when the consulate itself is active and
 * no inactive ConsulateService row restricts the service there. When the service
 * has no per-consulate rows at all (linkActive null), any active consulate is eligible.
 */
export function consulateEligibleForService(input: { consulateActive: boolean; linkActive: boolean | null }): boolean {
  return input.consulateActive && input.linkActive !== false;
}

export type ProcessingResolution =
  | { ok: true; selectedConsulateId: string | null; processingConsulateId: string | null; centralized: boolean; source: 'CENTRAL' | 'SELECTED' | 'ROUTED' | 'QUEUE' }
  | { ok: false; reason: 'CENTRAL_NOT_CONFIGURED' };

/**
 * Decide submission office vs actual processing center at creation time.
 * - Centralized services always process at the configured center, independent of
 *   the citizen's selected office (both are stored as separate fields).
 * - Otherwise the citizen's explicit selection wins; without a selection the
 *   existing smart-routing result is used (legacy behavior preserved).
 * - The result is fixed at creation: later office changes are a separate,
 *   audited, authorized operation and never silently reroute in-processing cases.
 */
export function resolveProcessing(input: {
  service: { centralized?: boolean | null; centralConsulateId?: string | null };
  selectedConsulateId?: string | null;
  routedConsulateId?: string | null;
}): ProcessingResolution {
  const selected = input.selectedConsulateId?.trim() ? input.selectedConsulateId : null;
  if (input.service.centralized) {
    const central = input.service.centralConsulateId?.trim() ? input.service.centralConsulateId : null;
    if (!central) return { ok: false, reason: 'CENTRAL_NOT_CONFIGURED' };
    return { ok: true, selectedConsulateId: selected, processingConsulateId: central, centralized: true, source: 'CENTRAL' };
  }
  if (selected) return { ok: true, selectedConsulateId: selected, processingConsulateId: selected, centralized: false, source: 'SELECTED' };
  const routed = input.routedConsulateId?.trim() ? input.routedConsulateId : null;
  if (routed) return { ok: true, selectedConsulateId: routed, processingConsulateId: routed, centralized: false, source: 'ROUTED' };
  return { ok: true, selectedConsulateId: null, processingConsulateId: null, centralized: false, source: 'QUEUE' };
}
