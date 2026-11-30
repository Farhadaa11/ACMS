// Default workflow; per-service definitions can supply their own `transitions` with the same shape.
// Every transition: allowed edge + role permission + gates (payment/docs/review) + mandatory reason where required.
export const DEFAULT_WORKFLOW = {
  version: 'default-1',
  transitions: [
    { from: 'APPLICATION_DRAFT', to: 'APPLICATION_SUBMITTED', roles: ['APPLICANT'], gates: ['VALIDATION_NOT_BLOCKED'] },
    { from: 'APPLICATION_SUBMITTED', to: 'AUTOMATIC_VALIDATION', roles: ['SYSTEM'], gates: [] },
    { from: 'AUTOMATIC_VALIDATION', to: 'DOCUMENT_REVIEW', roles: ['SYSTEM'], gates: ['AUTO_REVIEW_COMPLETED'] },
    { from: 'AUTOMATIC_VALIDATION', to: 'NEEDS_CORRECTION', roles: ['SYSTEM'], gates: [], reason: true },
    { from: 'DOCUMENT_REVIEW', to: 'IDENTITY_REVIEW', roles: ['DOCUMENT_REVIEWER', 'CONSULAR_OFFICER'], gates: ['DOCS_REVIEWED'] },
    { from: 'IDENTITY_REVIEW', to: 'FINANCIAL_REVIEW', roles: ['IDENTITY_REVIEWER', 'CONSULAR_OFFICER'], gates: ['NO_OPEN_DISCREPANCIES'] },
    { from: 'FINANCIAL_REVIEW', to: 'CONSULAR_REVIEW', roles: ['FINANCE_OFFICER'], gates: ['PAYMENT_VERIFIED'] },
    { from: 'CONSULAR_REVIEW', to: 'APPROVED', roles: ['CONSULAR_OFFICER', 'CONSULAR_MANAGER'], gates: ['NO_OPEN_DISCREPANCIES', 'PAYMENT_VERIFIED'], reason: true, notSameUserAs: 'submitter' },
    { from: 'APPROVED', to: 'PROCESSING', roles: ['CONSULAR_OFFICER', 'CONSULAR_MANAGER'], gates: [] },
    { from: 'PROCESSING', to: 'READY', roles: ['CONSULAR_OFFICER', 'CONSULAR_MANAGER'], gates: [] },
    { from: 'READY', to: 'COMPLETED', roles: ['CONSULAR_OFFICER', 'CONSULAR_MANAGER'], gates: [] },
    { from: 'NEEDS_CORRECTION', to: 'APPLICATION_SUBMITTED', roles: ['APPLICANT'], gates: ['VALIDATION_NOT_BLOCKED'] },
    ...['DOCUMENT_REVIEW', 'IDENTITY_REVIEW', 'FINANCIAL_REVIEW', 'CONSULAR_REVIEW'].flatMap((s) => [
      { from: s, to: 'NEEDS_CORRECTION', roles: ['DOCUMENT_REVIEWER', 'IDENTITY_REVIEWER', 'FINANCE_OFFICER', 'CONSULAR_OFFICER'], gates: [], reason: true },
      { from: s, to: 'REJECTED', roles: ['CONSULAR_OFFICER', 'CONSULAR_MANAGER'], gates: [], reason: true },
      { from: s, to: 'ON_HOLD', roles: ['CONSULAR_OFFICER', 'CONSULAR_MANAGER'], gates: [], reason: true }]),
    { from: 'APPLICATION_DRAFT', to: 'CANCELLED', roles: ['APPLICANT'], gates: [], reason: false },
  ],
};
const GATES = {
  VALIDATION_NOT_BLOCKED: (c) => !['BLOCKED', 'SYSTEM_ERROR', 'INCOMPLETE'].includes(c.autoReviewOutcome),
  AUTO_REVIEW_COMPLETED: (c) => !!c.autoReviewOutcome && c.autoReviewOutcome !== 'SYSTEM_ERROR', // SYSTEM_ERROR never advances
  DOCS_REVIEWED: (c) => c.documentsAllReviewed === true,
  NO_OPEN_DISCREPANCIES: (c) => (c.openDiscrepancies ?? 1) === 0,
  PAYMENT_VERIFIED: (c) => !c.paymentRequired || c.paymentStatus === 'VERIFIED',
};
/** actor: {userId, role}; ctx: case facts loaded by the SERVER (never from the client). */
export function checkTransition({ workflow = DEFAULT_WORKFLOW, from, to, actor, ctx = {}, reason }) {
  const t = workflow.transitions.find((x) => x.from === from && x.to === to);
  if (!t) return { ok: false, code: 'TRANSITION_NOT_ALLOWED' };
  if (!actor || !t.roles.includes(actor.role)) return { ok: false, code: 'ROLE_NOT_ALLOWED' };
  if (t.reason && !(typeof reason === 'string' && reason.trim().length >= 3)) return { ok: false, code: 'REASON_REQUIRED' };
  if (t.notSameUserAs === 'submitter' && ctx.submitterId && ctx.submitterId === actor.userId) return { ok: false, code: 'SEPARATION_OF_DUTIES' };
  for (const g of t.gates) { const f = GATES[g]; if (!f) return { ok: false, code: 'UNKNOWN_GATE' }; if (!f(ctx)) return { ok: false, code: `GATE_FAILED:${g}` }; }
  return { ok: true, transition: { from, to, workflowVersion: workflow.version } };
}
