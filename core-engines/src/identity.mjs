import { compareNames } from './names.mjs';
const RANK = { EXACT_MATCH: 0, MATCH_AFTER_NORMALIZATION: 1, INSUFFICIENT_DATA: 2, POSSIBLE_MATCH: 3, MISMATCH: 4 };
const NAME_FIELDS = ['firstName', 'lastName', 'fatherName'];
const STRICT_FIELDS = ['birthDate', 'documentNumber', 'gender'];
const norm = (v) => String(v ?? '').trim().toUpperCase().replace(/\s+/g, '');
/** form vs document-extracted data. Never auto-approves; autoPassEligible only when every field matches exactly/normalized. */
export function matchIdentity(form, doc, { ocrConfidence = {}, minConfidence = 0.85 } = {}) {
  const fields = [];
  for (const f of NAME_FIELDS) fields.push({ field: f, ...compareNames(form?.[f], doc?.[f]), expected: doc?.[f] ?? null, actual: form?.[f] ?? null });
  for (const f of STRICT_FIELDS) {
    const a = norm(form?.[f]), b = norm(doc?.[f]);
    fields.push({ field: f, result: !a || !b ? 'INSUFFICIENT_DATA' : a === b ? 'EXACT_MATCH' : 'MISMATCH', expected: doc?.[f] ?? null, actual: form?.[f] ?? null });
  }
  for (const f of fields) {
    const c = ocrConfidence[f.field];
    f.lowConfidence = typeof c === 'number' && c < minConfidence; // low OCR confidence is never auto-trusted
  }
  const overall = fields.reduce((w, f) => (RANK[f.result] > RANK[w] ? f.result : w), 'EXACT_MATCH');
  const discrepancies = fields.filter((f) => f.result === 'MISMATCH' || f.result === 'POSSIBLE_MATCH' || f.lowConfidence)
    .map((f) => ({ field: f.field, type: f.result, severity: f.result === 'MISMATCH' ? 'ERROR' : 'WARNING', expected: f.expected, actual: f.actual, needsHumanReview: true }));
  const autoPassEligible = overall === 'EXACT_MATCH' || overall === 'MATCH_AFTER_NORMALIZATION' ? !fields.some((f) => f.lowConfidence) : false;
  return { overall, fields, discrepancies, autoPassEligible };
}
