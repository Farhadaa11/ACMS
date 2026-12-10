export interface ReceiptFields { amount?: string; currency?: string; reference?: string; paymentDate?: string; provider?: string; statusText?: string; }

export interface PaymentContext { expectedAmount?: string; expectedCurrency?: string; expectedReference?: string; }

export interface ReceiptFinding { field: string; severity: 'INFO'|'WARNING'|'BLOCK'; message: string; }

export function compareReceipt(extracted: ReceiptFields, ctx: PaymentContext): ReceiptFinding[] {
  const findings: ReceiptFinding[] = [];
  if (ctx.expectedAmount && extracted.amount && extracted.amount !== ctx.expectedAmount) findings.push({ field: 'amount', severity: 'BLOCK', message: 'Amount mismatch' });
  if (ctx.expectedCurrency && extracted.currency && extracted.currency !== ctx.expectedCurrency) findings.push({ field: 'currency', severity: 'BLOCK', message: 'Currency mismatch' });
  if (ctx.expectedReference && extracted.reference && extracted.reference !== ctx.expectedReference) findings.push({ field: 'reference', severity: 'BLOCK', message: 'Reference mismatch' });
  if (!extracted.amount) findings.push({ field: 'amount', severity: 'WARNING', message: 'Amount unreadable' });
  if (!extracted.reference) findings.push({ field: 'reference', severity: 'WARNING', message: 'Reference unreadable' });
  return findings;
}

export function isAuthoritativePaymentConfirmed(): boolean { return false; }
