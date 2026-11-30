const FIELD_TYPES = new Set(['text', 'textarea', 'number', 'date', 'select', 'checkbox']);
const KEY_PATTERN = /^[a-zA-Z0-9_-]{1,48}$/;

/** Safely parse a server-provided service form schema. Invalid and duplicate fields are skipped. */
export function parseServiceFormSchema(raw) {
  let value = raw;
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw); } catch { return []; }
  }
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const fields = [];
  for (const item of value.slice(0, 40)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const key = typeof item.key === 'string' && KEY_PATTERN.test(item.key) ? item.key : '';
    const label = typeof item.label === 'string' ? item.label.trim().slice(0, 100) : '';
    if (!key || !label || seen.has(key)) continue;
    const type = FIELD_TYPES.has(item.type) ? item.type : 'text';
    let options;
    if (type === 'select') {
      const rawOptions = Array.isArray(item.options) ? item.options : [];
      options = [...new Set(rawOptions.filter(x => typeof x === 'string').map(x => x.trim()).filter(Boolean).map(x => x.slice(0, 80)))].slice(0, 30);
      if (options.length === 0) continue;
    }
    seen.add(key);
    fields.push({ key, label, type, required: item.required === true, ...(options ? { options } : {}) });
  }
  return fields;
}
