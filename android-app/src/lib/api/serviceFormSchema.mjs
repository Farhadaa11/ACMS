const FIELD_TYPES = new Set(['text', 'textarea', 'number', 'date', 'select', 'checkbox', 'name', 'phone', 'tazkira', 'passport', 'year']);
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
    const field = { key, label, type, required: item.required === true, ...(options ? { options } : {}) };
    if (item.requiredWhen && typeof item.requiredWhen.key === 'string' && KEY_PATTERN.test(item.requiredWhen.key) && Array.isArray(item.requiredWhen.in)) {
      field.requiredWhen = { key: item.requiredWhen.key, in: item.requiredWhen.in.filter(x => typeof x === 'string').map(x => x.slice(0, 100)).slice(0, 30) };
    }
    if (item.when === 'past' || item.when === 'future') field.when = item.when;
    if (typeof item.min === 'number' && Number.isFinite(item.min)) field.min = item.min;
    if (typeof item.max === 'number' && Number.isFinite(item.max)) field.max = item.max;
    if (typeof item.hint === 'string' && item.hint.trim()) field.hint = item.hint.trim().slice(0, 160);
    fields.push(field);
  }
  return fields;
}
