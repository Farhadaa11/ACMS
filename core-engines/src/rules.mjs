// Versioned rule engine. Only rules that are ACTIVE, approved, and inside their effective window run.
// UNVERIFIED_NEEDS_APPROVAL / DRAFT rules are reported as skipped, never executed as official.
export const OUTCOMES = ['AUTO_PASS', 'NEEDS_REVIEW', 'INCOMPLETE', 'BLOCKED', 'SYSTEM_ERROR'];
const get = (o, p) => String(p).split('.').reduce((v, k) => (v == null ? undefined : v[k]), o);
const empty = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && !v.length);
const OPS = {
  required: (c, ctx) => !empty(get(ctx, c.field)),
  equals: (c, ctx) => get(ctx, c.field) === c.value,
  in: (c, ctx) => c.values.includes(get(ctx, c.field)),
  minLength: (c, ctx) => String(get(ctx, c.field) ?? '').length >= c.value,
  maxLength: (c, ctx) => String(get(ctx, c.field) ?? '').length <= c.value,
  ageBetween: (c, ctx) => { const a = get(ctx, c.field); return Number.isInteger(a) && a >= (c.min ?? 0) && a <= (c.max ?? 200); },
  dateAfter: (c, ctx) => { const a = get(ctx, c.field), b = get(ctx, c.other); return !!a && !!b && a > b; },
  notBefore: (c, ctx) => { const a = get(ctx, c.field), b = get(ctx, c.other); return !!a && !!b && a >= b; },
  documentPresent: (c, ctx) => (get(ctx, 'documents') || []).some((d) => d.type === c.docType && d.status !== 'REJECTED'),
};
function test(cond, ctx) {
  if (!cond) return true;
  if (cond.all) return cond.all.every((c) => test(c, ctx));
  if (cond.any) return cond.any.some((c) => test(c, ctx));
  if (cond.not) return !test(cond.not, ctx);
  const f = OPS[cond.op]; if (!f) throw new Error(`UNKNOWN_OP:${cond.op}`);
  return f(cond, ctx);
}
export function isRunnable(rule, now) {
  if (rule.status !== 'ACTIVE') return { ok: false, reason: `STATUS_${rule.status}` };
  if (!rule.approvedBy) return { ok: false, reason: 'NOT_APPROVED' };
  if (rule.effectiveFrom && now < rule.effectiveFrom) return { ok: false, reason: 'NOT_YET_EFFECTIVE' };
  if (rule.expiresAt && now >= rule.expiresAt) return { ok: false, reason: 'EXPIRED' };
  return { ok: true };
}
const SEV = { INFO: 0, WARNING: 1, ERROR: 2, CRITICAL: 3 };
/** rule: {id, version, serviceId, severity, when?, require, category?: 'DOCUMENT'|'FIELD'|..., errorCode, userMessage, staffMessage}. Violation = `require` fails while `when` holds. */
export function evaluateRules(rules, ctx, { now, serviceId } = {}) {
  const violations = [], skipped = [], executed = [];
  let systemError = null;
  for (const r of rules) {
    if (serviceId && r.serviceId && r.serviceId !== serviceId) continue;
    const run = isRunnable(r, now);
    if (!run.ok) { skipped.push({ id: r.id, version: r.version, reason: run.reason }); continue; }
    try {
      if (!test(r.when, ctx)) continue;
      executed.push({ id: r.id, version: r.version });
      if (!test(r.require, ctx)) violations.push({ ruleId: r.id, version: r.version, severity: r.severity, category: r.category, errorCode: r.errorCode, userMessage: r.userMessage, staffMessage: r.staffMessage });
    } catch (e) { systemError = { ruleId: r.id, error: String(e.message) }; break; } // fail closed
  }
  let outcome = 'AUTO_PASS';
  if (systemError) outcome = 'SYSTEM_ERROR';
  else {
    const max = violations.reduce((m, v) => Math.max(m, SEV[v.severity] ?? 3), -1);
    if (max >= SEV.CRITICAL) outcome = 'BLOCKED';
    else if (max >= SEV.ERROR) outcome = violations.some((v) => v.category === 'DOCUMENT' || v.category === 'FIELD') ? 'INCOMPLETE' : 'BLOCKED';
    else if (max === SEV.WARNING) outcome = 'NEEDS_REVIEW';
  }
  return { outcome, violations, skipped, executed, systemError };
}
