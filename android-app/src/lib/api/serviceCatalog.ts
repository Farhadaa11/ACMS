import { apiRequest } from './client';
export type FormFieldType = 'text'|'textarea'|'number'|'date'|'select'|'checkbox'|'name'|'phone'|'tazkira'|'passport'|'year';
export type FormField = { key: string; label: string; type: FormFieldType; required?: boolean; options?: string[]; requiredWhen?: { key: string; in: string[] }; when?: 'past'|'future'; min?: number; max?: number; hint?: string };
export type ConsularService = {
  id: string; code: string; title: string; description?: string | null;
  audience?: 'AFGHAN' | 'NON_AFGHAN'; fee?: number; estimatedDays?: number;
  requirements?: string | null; formSchema?: unknown; active?: boolean;
};
function isService(value: unknown): value is ConsularService {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && typeof row.code === 'string' && typeof row.title === 'string' &&
    (row.fee === undefined || (typeof row.fee === 'number' && Number.isFinite(row.fee) && row.fee >= 0)) &&
    (row.estimatedDays === undefined || (typeof row.estimatedDays === 'number' && Number.isInteger(row.estimatedDays) && row.estimatedDays > 0));
}
export { parseServiceFormSchema } from './serviceFormSchema.mjs';
export async function fetchServiceCatalog(): Promise<ConsularService[]> {
  const rows = await apiRequest<unknown>('/api/services');
  if (!Array.isArray(rows)) throw new Error('پاسخ فهرست خدمات از سرور معتبر نیست.');
  return rows.filter(isService);
}
