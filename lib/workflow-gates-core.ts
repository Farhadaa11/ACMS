import type { StepDef } from './workflow-engine-core';
import { isStatus, needsSecondApproval } from './request-status';

const norm = (v: unknown) => String(v ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');

/** مرحلهٔ مالی نباید پیش از بررسی مالی به‌عنوان بررسی کنسولی تشخیص داده شود. */
export function isFinanceWorkflowStep(step: Pick<StepDef, 'code' | 'requiredPermission' | 'approverRole'>): boolean {
  const code = norm(step.code);
  const permission = norm(step.requiredPermission);
  return step.approverRole === 'FINANCE' || permission.startsWith('FINANCE.') ||
    permission.startsWith('INVOICE.') || permission.startsWith('PAYMENT.') ||
    /(^|_)(FINANCE|PAYMENT|INVOICE)(_|$)/.test(code);
}

/** هر مرحله‌ای که پرونده را وارد بررسی/عملیات بخش می‌کند، باید از دروازهٔ مالی عبور کند. */
export function requiresVerifiedPaymentBeforeStep(step: Pick<StepDef, 'code' | 'requiredPermission' | 'approverRole' | 'mapsToStatus'>): boolean {
  if (isFinanceWorkflowStep(step)) return false;
  const permission = norm(step.requiredPermission);
  const code = norm(step.code);
  const target = norm(step.mapsToStatus);
  return permission.startsWith('CASE.') || permission.startsWith('DOCUMENT.') ||
    /(^|_)(DOCUMENT|DOC|CASE|CONSULAR|DEPARTMENT|EXPERT|MANAGER|PROCESSING|ARCHIVE|ISSUANCE|DELIVERY)(_|$)/.test(code) ||
    ['UNDER_REVIEW', 'DOCUMENTS_COMPLETED', 'EXPERT_APPROVED', 'MANAGER_APPROVED', 'IN_PROGRESS'].includes(target);
}

/** خروج از گام بررسی کنسولی/مدارک باید آخرین نسخهٔ مدارک را تأییدشده ببیند؛ حتی اگر مدیر برای گام نام سفارشی گذاشته باشد. */
export function requiresDocumentApprovalBeforeLeavingStep(step: Pick<StepDef, 'code' | 'requiredPermission' | 'approverRole' | 'mapsToStatus'>): boolean {
  if (isFinanceWorkflowStep(step)) return false;
  const permission = norm(step.requiredPermission);
  const code = norm(step.code);
  const target = norm(step.mapsToStatus);
  return permission === 'CASE.REVIEW' || permission.startsWith('DOCUMENT.') ||
    /(^|_)(DOCUMENT|DOC|CASE|CONSULAR|DEPARTMENT)_?(REVIEW|CHECK)(_|$)/.test(code) ||
    ['UNDER_REVIEW', 'DOCUMENTS_COMPLETED', 'EXPERT_APPROVED', 'MANAGER_APPROVED', 'IN_PROGRESS'].includes(target);
}

/** وضعیت‌هایی که دیگر نباید گردش‌کار تازه برایشان شروع شود. */
export function isWorkflowStartableStatus(status: string): boolean {
  const value = norm(status);
  return isStatus(value) && !['COMPLETED', 'READY_FOR_PICKUP', 'REJECTED', 'ARCHIVED', 'ISSUED'].includes(value);
}

/** وضعیت‌های نهایی/دارای سند رسمی یا تأیید دومرحله‌ای از مسیر اختصاصی خود عبور می‌کنند. */
export function requiresDedicatedStatusFlow(status: string): boolean {
  const value = norm(status);
  return value === 'ARCHIVED' || value === 'ISSUED' || needsSecondApproval(value);
}
