import type { FormField } from '../api/serviceCatalog';

export type ServiceFormValues = Record<string, unknown>;
export type ServiceFormErrors = Record<string, string>;
const MAX_TEXT = 2000;
const SAFE_KEY = /^[a-zA-Z0-9_-]{1,48}$/;
const SAFE_SERVICE_ID = /^[a-zA-Z0-9_-]{5,128}$/;

const faDigits = (v: string) => v.replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0)).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660));

const NAME = /^[\p{L}\p{M}][\p{L}\p{M}\s.'\-‌]{1,79}$/u;
const PHONE = /^\+?[0-9]{8,15}$/;
const TAZKIRA = /^[0-9][0-9\-\/]{3,24}$/;
const PASSPORT = /^[A-Z]{1,2}[0-9]{6,9}$/;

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
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());

  for (const field of fields) {
    if (!SAFE_KEY.test(field.key) || seen.has(field.key)) {
      errors[field.key] = 'ساختار فیلد معتبر نیست.';
      continue;
    }
    seen.add(field.key);
    const rawValue = values[field.key];
    let value: unknown = typeof rawValue === 'string' ? rawValue.trim() : rawValue;
    if (typeof value === 'string') {
      let text = value.replace(/\s+/g, ' ').slice(0, 1000);
      if (['number', 'phone', 'tazkira', 'passport', 'year', 'date'].includes(field.type)) text = faDigits(text);
      if (field.type === 'phone') text = text.replace(/[\s\-()]/g, '');
      if (field.type === 'passport') text = text.toUpperCase().replace(/\s/g, '');
      value = text;
    }
    const empty = value === undefined || value === null || value === '';
    const need = !!field.required || (field.requiredWhen ? field.requiredWhen.in.includes(String(values[field.requiredWhen.key] ?? '').trim()) : false);
    if (field.required && (empty || (field.type === 'checkbox' && value !== true))) {
      errors[field.key] = 'تکمیل این فیلد ضروری است.';
      continue;
    }
    if (need && empty) {
      errors[field.key] = 'فیلد «' + field.label + '» الزامی است.';
      continue;
    }
    if (empty) continue;
    const label = field.label || field.key;
    if (field.type === 'checkbox' && typeof value !== 'boolean') {
      errors[field.key] = 'مقدار این گزینه معتبر نیست.';
    } else if (field.type === 'name') {
      if (typeof value !== 'string' || !NAME.test(value)) errors[field.key] = 'فیلد «' + label + '» فقط باید شامل حروف باشد (بدون رقم و نمادهای عجیب).';
    } else if (field.type === 'phone') {
      if (typeof value !== 'string' || !PHONE.test(value)) errors[field.key] = 'فیلد «' + label + '» نامعتبر است (فقط رقم، با + اختیاری، ۸ تا ۱۵ رقم).';
    } else if (field.type === 'tazkira') {
      if (typeof value !== 'string' || !TAZKIRA.test(value)) errors[field.key] = 'فیلد «' + label + '» نامعتبر است (فقط رقم و - یا /).';
    } else if (field.type === 'passport') {
      if (typeof value !== 'string' || !PASSPORT.test(value.toUpperCase())) errors[field.key] = 'فیلد «' + label + '» ناممعتبر است (یک یا دو حرف انگلیسی و ۶ تا ۹ رقم، مثل P01234567).';
    } else if (field.type === 'number') {
      const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
      if (!/^-?[0-9]+(\.[0-9]+)?$/.test(text) || !Number.isFinite(Number(text))) errors[field.key] = 'فیلد «' + label + '» باید عدد باشد.';
      else {
        const n = Number(text);
        if (field.min !== undefined && n < field.min) errors[field.key] = 'فیلد «' + label + '» نباید کمتر از ' + field.min + ' باشد.';
        if (field.max !== undefined && n > field.max) errors[field.key] = 'فیلد «' + label + '» نباید بیشتر از ' + field.max + ' باشد.';
      }
    } else if (field.type === 'year') {
      if (typeof value !== 'string' || !/^[0-9]{4}$/.test(value)) errors[field.key] = 'فیلد «' + label + '» باید سال چهار رقمی باشد.';
      else {
        const n = Number(value);
        if (n < 1200 || n > 2200) errors[field.key] = 'فیلد «' + label + '» سال ناممعتبر است.';
      }
    } else if (field.type === 'date') {
      if (typeof value !== 'string' || !isRealIsoDate(value)) errors[field.key] = 'تاریخ معتبر وارد کنید (YYYY-MM-DD).';
      else {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
        if (m) {
          const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
          if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3] || +m[1] < 1900) {
            errors[field.key] = 'فیلد «' + label + '» ناممعتبر است.';
          } else {
            if (field.when === 'past' && d.getTime() > todayUtc) errors[field.key] = 'فیلد «' + label + '» نمی‌تواند در آینده باشد.';
            if (field.when === 'future' && d.getTime() < todayUtc) errors[field.key] = 'فیلد «' + label + '» نمی‌تواند در گذشته باشد.';
          }
        }
      }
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
