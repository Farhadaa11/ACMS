// منطق خالص فرم تعریف گردش‌کار (بدون React) تا بدون مرورگر قابل آزمون باشد. سرور همین قواعد را دوباره و قطعی اعمال می‌کند.
import { PERMISSIONS, ROLES } from './rbac-core.ts';
import { REQUEST_STATUSES } from './request-status.ts';

export type StepRow = { code: string; name: string; requiredPermission: string; approverRole: string; requireDistinctApprover: boolean; slaHours: string; mapsToStatus: string };
export const emptyStep = (n: number): StepRow => ({ code: 'STEP_' + n, name: '', requiredPermission: 'case.review', approverRole: '', requireDistinctApprover: true, slaHours: '', mapsToStatus: '' });
export const APPROVER_ROLES = ROLES.filter(r => r !== 'CITIZEN');

/** تبدیل ردیف‌های فرم به بدنهٔ API یا فهرست خطاهای فارسی (تابع خالص و قابل آزمون). */
export function buildSteps(rows: StepRow[]): { steps: any[]; errors: string[] } {
  const errors: string[] = [];
  if (rows.length === 0) errors.push('حداقل یک گام لازم است.');
  if (rows.length > 50) errors.push('حداکثر ۵۰ گام مجاز است.');
  const seen = new Set<string>();
  const steps = rows.map((r, i) => {
    const n = i + 1, code = r.code.trim(), name = r.name.trim();
    if (!/^[A-Z0-9_]{2,40}$/.test(code)) errors.push(`گام ${n}: کد باید ۲ تا ۴۰ حرف بزرگ انگلیسی/عدد/زیرخط باشد.`);
    if (seen.has(code)) errors.push(`گام ${n}: کد تکراری است.`); seen.add(code);
    if (name.length < 2 || name.length > 120) errors.push(`گام ${n}: نام باید ۲ تا ۱۲۰ نویسه باشد.`);
    if (!(PERMISSIONS as readonly string[]).includes(r.requiredPermission)) errors.push(`گام ${n}: مجوز لازم نامعتبر است.`);
    if (r.approverRole && !(APPROVER_ROLES as readonly string[]).includes(r.approverRole)) errors.push(`گام ${n}: نقش تأییدکننده نامعتبر است.`);
    if (r.mapsToStatus && !(REQUEST_STATUSES as readonly string[]).includes(r.mapsToStatus)) errors.push(`گام ${n}: وضعیت پرونده نامعتبر است.`);
    let sla: number | null = null;
    if (r.slaHours.trim() !== '') {
      const v = Number(r.slaHours);
      if (!Number.isInteger(v) || v < 1 || v > 24 * 365) errors.push(`گام ${n}: مهلت (ساعت) باید عدد صحیح ۱ تا ۸۷۶۰ باشد.`); else sla = v;
    }
    return { order: n, code, name, requiredPermission: r.requiredPermission, approverRole: r.approverRole || null, requireDistinctApprover: r.requireDistinctApprover, slaHours: sla, mapsToStatus: r.mapsToStatus || null };
  });
  return { steps, errors };
}

/** پیام فارسی برای کدهای جزئیات INVALID_STEPS که سرور برمی‌گرداند. */
export function explainDetail(detail?: string): string {
  if (!detail) return '';
  const M: Record<string, string> = { NO_STEPS: 'حداقل یک گام لازم است', ORDER_NOT_CONTIGUOUS: 'ترتیب گام‌ها پیوسته نیست', DUPLICATE_CODE: 'کد گام‌ها تکراری است', NO_PERMISSION: 'مجوز گام خالی است', BAD_SLA: 'مهلت گام نامعتبر است', UNKNOWN_PERMISSION: 'مجوز ناشناخته', UNKNOWN_STATUS: 'وضعیت ناشناخته', UNKNOWN_ROLE: 'نقش ناشناخته', DEDICATED_STATUS_FLOW_REQUIRED: 'این وضعیت باید از مسیر اختصاصی بایگانی، صدور یا تأیید نهایی ثبت شود' };
  return detail.split(',').map(d => { const [k, c] = d.split(':'); return (M[k] ?? k) + (c ? ` (${c})` : ''); }).join('؛ ');
}

