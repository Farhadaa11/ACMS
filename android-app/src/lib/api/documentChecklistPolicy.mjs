const VALID_STATUS = new Set(['uploaded', 'under_review', 'approved', 'rejected', 'missing']);

/** Client-side checklist policy. The server must independently enforce submission requirements. */
export function evaluateDocumentChecklist(checklist) {
  if (!Array.isArray(checklist) || checklist.length > 200) throw new Error('DOCUMENT_CHECKLIST_INVALID');
  const seen = new Set();
  const normalized = checklist.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item) ||
        typeof item.code !== 'string' || !item.code.trim() || item.code.length > 64 ||
        typeof item.required !== 'boolean' || !VALID_STATUS.has(item.status)) {
      throw new Error('DOCUMENT_CHECKLIST_ITEM_INVALID');
    }
    const code = item.code.trim();
    if (seen.has(code)) throw new Error('DOCUMENT_CHECKLIST_DUPLICATE');
    seen.add(code);
    return { code, required: item.required, status: item.status };
  });
  const required = normalized.filter((item) => item.required);
  const missing = required.filter((item) => item.status === 'missing' || item.status === 'rejected');
  const pending = required.filter((item) => item.status === 'uploaded' || item.status === 'under_review');
  return {
    valid: true,
    canSubmit: required.length > 0 && missing.length === 0 && pending.length === 0,
    requiredCount: required.length,
    approvedCount: required.filter((item) => item.status === 'approved').length,
    missingCodes: missing.map((item) => item.code),
    pendingCodes: pending.map((item) => item.code),
    optionalRejectedCodes: normalized.filter((item) => !item.required && item.status === 'rejected').map((item) => item.code),
  };
}
