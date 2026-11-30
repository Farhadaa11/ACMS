import type { FormField } from '../api/serviceCatalog';

export type ServiceFormValues = Record<string, unknown>;
export type ServiceFormErrors = Record<string, string>;
const MAX_TEXT = 2000;
const SAFE_KEY = /^[a-zA-Z0-9_-]{1,48}$/;
const SAFE_SERVICE_ID = /^[a-zA-Z0-9_-]{5,128}$/;

function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Client-side validation only; server must repeat all checks before accepting a request. */
export function validateServiceForm(fields: FormField[], values: ServiceFormValues): ServiceFormErrors {
  const errors: ServiceFormErrors = {};
  const seen = new Set<string>();
  for (const field of fields) {
    if (!SAFE_KEY.test(field.key) || seen.has(field.key)) {
      errors[field.key] = 'ساختار فیلد معتبر نیست.';
      continue;
    }
    seen.add(field.key);
    const value = values[field.key];
    const empty = value === undefined || value === null || value === '';
    if (field.required && (empty || (field.type === 'checkbox' && value !== true))) {
      errors[field.key] = 'تکمیل این فیلد ضروری است.';
      continue;
    }
    if (empty) continue;
    if (field.type === 'checkbox' && typeof value !== 'boolean') {
      errors[field.key] = 'مقدار این گزینه معتبر نیست.';
    } else if (field.type === 'number') {
      const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
      if (!/^\d{1,12}$/.test(text)) errors[field.key] = 'فقط عدد معتبر وارد کنید.';
    } else if (field.type === 'date') {
      if (typeof value !== 'string' || !isRealIsoDate(value)) errors[field.key] = 'تاریخ معتبر وارد کنید (YYYY-MM-DD).';
    } else if (field.type === 'select') {
      if (typeof value !== 'string' || !field.options?.includes(value)) errors[field.key] = 'یک گزینه معتبر انتخاب کنید.';
    } else if (field.type === 'text' || field.type === 'textarea') {
      if (typeof value !== 'string' || value.length > MAX_TEXT) errors[field.key] = 'متن واردشده بیش از حد طولانی یا نامعتبر است.';
    }
  }
  return errors;
}

/** Payload is a draft only. Schema keys are allow-listed when provided; server remains authoritative. */
export function buildRequestDraft(serviceId: string, values: ServiceFormValues, fields?: FormField[]) {
  if (!SAFE_SERVICE_ID.test(serviceId)) throw new Error('شناسه خدمت معتبر نیست.');
  const allowed = fields ? new Set(fields.filter(f => SAFE_KEY.test(f.key)).map(f => f.key)) : undefined;
  const formData: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    if (!SAFE_KEY.test(key) || (allowed && !allowed.has(key))) continue;
    if (typeof value === 'string') formData[key] = value.slice(0, MAX_TEXT);
    else if (typeof value === 'boolean') formData[key] = value ? 'true' : 'false';
    else if (typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= 0 && value <= 999999999999) formData[key] = String(value);
  }
  return { serviceId, formData };
}
