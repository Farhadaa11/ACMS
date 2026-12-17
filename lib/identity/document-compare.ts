/**
 * Cross-document consistency engine (pure).
 * Compares extracted document values with form/profile values and explains
 * every result in Persian for citizens and staff. OCR uncertainty alone
 * never rejects a citizen: unclear critical fields become
 * LOW_CONFIDENCE / MANUAL_REVIEW_REQUIRED, never a silent MATCH.
 * Similar-looking numbers are never treated as identical.
 */
import { nameKey, numberKey, ocrThresholds, CRITICAL_FIELDS } from './ocr-extract';

export type CompareResult =
  | 'MATCH'
  | 'MISMATCH'
  | 'LOW_CONFIDENCE'
  | 'MISSING'
  | 'EXPIRED'
  | 'MANUAL_REVIEW_REQUIRED';

export type CompareKind = 'name' | 'number' | 'date' | 'expiry' | 'text' | 'amount';

export interface CompareInput {
  field: string;
  labelFa: string;
  kind?: CompareKind;
  formValue?: string | null;
  docValue?: string | null;
  docNormalized?: string | null;
  docConfidence?: number;
}

export interface Comparison {
  field: string;
  labelFa: string;
  result: CompareResult;
  formValue: string | null;
  docValue: string | null;
  confidence?: number;
  explanationFa: string;
  recommendationFa: string;
}

const MESSAGES: Record<string, { mismatch: string; missing: string; low: string; manual: string; retake: string }> = {
  fullName: {
    mismatch: 'نام درج‌شده در فرم با نام خوانده‌شده از مدرک متفاوت است.',
    missing: 'نام از تصویر مدرک خوانده نشد.',
    low: 'نام روی مدرک واضح خوانده نشد؛ نتیجه قطعی نیست.',
    manual: 'نام خوانده‌شده اطمینان کافی ندارد و باید توسط کارمند بررسی شود.',
    retake: 'اگر نام در فرم درست است، تصویر واضح‌تری از مدرک بارگذاری کنید.',
  },
  fatherName: {
    mismatch: 'نام پدر درج‌شده در فرم با نام پدر خوانده‌شده از مدرک متفاوت است.',
    missing: 'نام پدر از تصویر مدرک خوانده نشد.',
    low: 'نام پدر روی مدرک واضح خوانده نشد؛ نتیجه قطعی نیست.',
    manual: 'نام پدر خوانده‌شده اطمینان کافی ندارد و باید توسط کارمند بررسی شود.',
    retake: 'تصویر واضح‌تری از بخش نام پدر بارگذاری کنید.',
  },
  grandfatherName: {
    mismatch: 'نام پدرکلان درج‌شده در فرم با نام پدرکلان خوانده‌شده از مدرک متفاوت است.',
    missing: 'نام پدرکلان از تصویر مدرک خوانده نشد.',
    low: 'نام پدرکلان روی مدرک واضح خوانده نشد؛ نتیجه قطعی نیست.',
    manual: 'نام پدرکلان خوانده‌شده اطمینان کافی ندارد و باید توسط کارمند بررسی شود.',
    retake: 'تصویر واضح‌تری از بخش نام پدرکلان بارگذاری کنید.',
  },
  documentNumber: {
    mismatch: 'شماره مدرک واردشده با شماره خوانده‌شده از مدرک مطابقت ندارد.',
    missing: 'شماره مدرک از تصویر خوانده نشد.',
    low: 'شماره مدرک واضح خوانده نشد؛ نتیجه قطعی نیست.',
    manual: 'شماره مدرک خوانده‌شده اطمینان کافی ندارد و باید توسط کارمند بررسی شود.',
    retake: 'تصویر واضح و مستقیم از صفحه مشخصات بارگذاری کنید.',
  },
  birthDate: {
    mismatch: 'تاریخ تولد در مدرک با تاریخ تولد ثبت‌شده مطابقت ندارد.',
    missing: 'تاریخ تولد از تصویر مدرک خوانده نشد.',
    low: 'تاریخ تولد واضح خوانده نشد؛ نتیجه قطعی نیست.',
    manual: 'تاریخ تولد خوانده‌شده اطمینان کافی ندارد و باید توسط کارمند بررسی شود.',
    retake: 'تصویر واضح‌تری از بخش تاریخ تولد بارگذاری کنید.',
  },
  expiryDate: {
    mismatch: 'تاریخ انقضای خوانده‌شده با مقدار فرم مطابقت ندارد.',
    missing: 'تاریخ انقضا از تصویر مدرک خوانده نشد.',
    low: 'تاریخ انقضا واضح خوانده نشد؛ نتیجه قطعی نیست.',
    manual: 'تاریخ انقضا خوانده‌شده اطمینان کافی ندارد و باید توسط کارمند بررسی شود.',
    retake: 'تصویر واضح‌تری از صفحه مشخصات بارگذاری کنید.',
  },
  traceNumber: {
    mismatch: 'شماره پیگیری فیش با اطلاعات پرداخت مطابقت ندارد.',
    missing: 'شماره پیگیری فیش قابل خواندن نیست.',
    low: 'شماره پیگیری فیش واضح خوانده نشد؛ نتیجه قطعی نیست.',
    manual: 'شماره پیگیری خوانده‌شده اطمینان کافی ندارد و باید توسط کارمند بررسی شود.',
    retake: 'تصویر واضح‌تری از رسید بانکی بارگذاری کنید.',
  },
  amount: {
    mismatch: 'مبلغ فیش با مبلغ موردنیاز این خدمت یکسان نیست.',
    missing: 'مبلغ از رسید خوانده نشد.',
    low: 'مبلغ فیش واضح خوانده نشد؛ نتیجه قطعی نیست.',
    manual: 'مبلغ خوانده‌شده اطمینان کافی ندارد و باید توسط کارمند بررسی شود.',
    retake: 'تصویر واضح‌تری از رسید بانکی بارگذاری کنید.',
  },
  paymentDate: {
    mismatch: 'تاریخ پرداخت با تراکنش ثبت‌شده مطابقت ندارد.',
    missing: 'تاریخ پرداخت از رسید خوانده نشد.',
    low: 'تاریخ پرداخت واضح خوانده نشد؛ نتیجه قطعی نیست.',
    manual: 'تاریخ پرداخت خوانده‌شده اطمینان کافی ندارد و باید توسط کارمند بررسی شود.',
    retake: 'تصویر واضح‌تری از رسید بانکی بارگذاری کنید.',
  },
};

function msg(field: string, labelFa: string) {
  return MESSAGES[field] || {
    mismatch: `${labelFa} درج‌شده در فرم با مقدار خوانده‌شده از مدرک متفاوت است.`,
    missing: `${labelFa} از تصویر مدرک خوانده نشد.`,
    low: `${labelFa} روی مدرک واضح خوانده نشد؛ نتیجه قطعی نیست.`,
    manual: `${labelFa} خوانده‌شده اطمینان کافی ندارد و باید توسط کارمند بررسی شود.`,
    retake: 'تصویر واضح‌تری از مدرک بارگذاری کنید.',
  };
}

function normalizeForKind(kind: CompareKind, v: string): string {
  switch (kind) {
    case 'name':
      return nameKey(v);
    case 'number':
      return numberKey(v);
    case 'date':
    case 'expiry':
      return v.slice(0, 10);
    case 'amount':
      return v.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
    default:
      return nameKey(v);
  }
}

export function compareOne(input: CompareInput, env: NodeJS.ProcessEnv = process.env, now = new Date()): Comparison {
  const kind = input.kind || 'text';
  const m = msg(input.field, input.labelFa);
  const docValue = input.docValue?.trim() ? input.docValue.trim() : null;
  const formValue = input.formValue?.trim() ? input.formValue.trim() : null;
  const base = { field: input.field, labelFa: input.labelFa, formValue, docValue, confidence: input.docConfidence };

  if (docValue && input.docConfidence !== undefined) {
    const { min, critical } = ocrThresholds(env);
    const isCritical = CRITICAL_FIELDS.has(input.field) || kind === 'number' || kind === 'date' || kind === 'expiry' || kind === 'amount';
    if (isCritical && input.docConfidence < critical) {
      return {
        ...base,
        result: 'MANUAL_REVIEW_REQUIRED',
        explanationFa: m.manual,
        recommendationFa: m.retake,
      };
    }
    if (!isCritical && input.docConfidence < min) {
      return { ...base, result: 'LOW_CONFIDENCE', explanationFa: m.low, recommendationFa: m.retake };
    }
  }

  if (kind === 'expiry' && docValue) {
    const t = Date.parse(docValue.slice(0, 10) + 'T00:00:00Z');
    if (Number.isFinite(t) && t < now.getTime()) {
      return {
        ...base,
        result: 'EXPIRED',
        explanationFa: 'مدرک منقضی شده است.',
        recommendationFa: 'مدرک معتبر و تمدیدشده بارگذاری کنید.',
      };
    }
  }

  if (!docValue) {
    return {
      ...base,
      result: 'MISSING',
      explanationFa: m.missing,
      recommendationFa: m.retake,
    };
  }
  if (!formValue) {
    return {
      ...base,
      result: 'MANUAL_REVIEW_REQUIRED',
      explanationFa: `${input.labelFa} در فرم وارد نشده است و مقایسه خودکار ممکن نیست.`,
      recommendationFa: 'مقدار را در فرم تکمیل کنید یا اجازه دهید کارمند بررسی کند.',
    };
  }

  const docCmp = input.docNormalized?.trim() ? input.docNormalized.trim() : docValue;
  const a = normalizeForKind(kind, formValue);
  const b = normalizeForKind(kind, docCmp);
  if (a && a === b) {
    return {
      ...base,
      result: 'MATCH',
      explanationFa: `${input.labelFa} با مقدار مدرک مطابقت دارد.`,
      recommendationFa: 'اقدامی لازم نیست.',
    };
  }
  return { ...base, result: 'MISMATCH', explanationFa: m.mismatch, recommendationFa: 'مقدار فرم را اصلاح کنید یا اگر درست است، تصویر واضح‌تری از مدرک بارگذاری کنید تا کارمند بررسی کند.' };
}

export function compareFields(inputs: CompareInput[], env: NodeJS.ProcessEnv = process.env, now = new Date()): Comparison[] {
  return inputs.map((i) => compareOne(i, env, now));
}

/** boolean match derived from a comparison (true=MATCH, false=MISMATCH, else null) */
export function comparisonToBoolean(c: Comparison | undefined): boolean | null {
  if (!c) return null;
  if (c.result === 'MATCH') return true;
  if (c.result === 'MISMATCH' || c.result === 'EXPIRED') return false;
  return null;
}

export type ReconciliationResult =
  | 'VERIFIED'
  | 'AMOUNT_MISMATCH'
  | 'REFERENCE_NOT_FOUND'
  | 'DATE_MISMATCH'
  | 'CURRENCY_MISMATCH'
  | 'BENEFICIARY_MISMATCH'
  | 'DUPLICATE_REFERENCE'
  | 'PENDING_BANK_CONFIRMATION'
  | 'MANUAL_REVIEW_REQUIRED';

/**
 * Payment-slip reconciliation label. OCR alone can NEVER produce VERIFIED:
 * the authoritative confirmation is the existing FINANCE approval (or a
 * future bank/gateway feed). Best OCR outcome is PENDING_BANK_CONFIRMATION.
 */
export function reconcileReceipt(input: {
  ocrStatus: string;
  dateMatch: boolean | null;
  amountMatch: boolean | null;
  traceMatch: boolean | null;
  bankMatch: boolean | null;
  currencyMatch?: boolean | null;
  duplicateTrace: boolean;
}): { result: ReconciliationResult; messageFa: string } {
  if (input.duplicateTrace) {
    return { result: 'DUPLICATE_REFERENCE', messageFa: 'این شماره پیگیری قبلاً برای پرداخت دیگری ثبت شده است؛ رسید تکراری پذیرفته نمی‌شود.' };
  }
  if (input.ocrStatus !== 'EXTRACTED') {
    return { result: 'MANUAL_REVIEW_REQUIRED', messageFa: 'اطلاعات رسید به‌صورت خودکار خوانده نشد و بررسی مالی لازم است.' };
  }
  if (input.amountMatch === false) {
    return { result: 'AMOUNT_MISMATCH', messageFa: 'مبلغ فیش با مبلغ موردنیاز این خدمت یکسان نیست.' };
  }
  if (input.traceMatch === false) {
    return { result: 'REFERENCE_NOT_FOUND', messageFa: 'شماره پیگیری فیش با اطلاعات پرداخت مطابقت ندارد.' };
  }
  if (input.dateMatch === false) {
    return { result: 'DATE_MISMATCH', messageFa: 'تاریخ پرداخت با تراکنش ثبت‌شده مطابقت ندارد.' };
  }
  if (input.currencyMatch === false) {
    return { result: 'CURRENCY_MISMATCH', messageFa: 'واحد پول فیش با مبلغ فاکتور مطابقت ندارد.' };
  }
  if (input.bankMatch === false) {
    return { result: 'BENEFICIARY_MISMATCH', messageFa: 'بانک یا مقصد پرداخت فیش با اطلاعات ثبت‌شده مطابقت ندارد.' };
  }
  if (input.dateMatch === null || input.amountMatch === null || input.traceMatch === null || input.bankMatch === null) {
    return { result: 'MANUAL_REVIEW_REQUIRED', messageFa: 'بخشی از اطلاعات فیش خوانده نشد و بررسی مالی لازم است.' };
  }
  return { result: 'PENDING_BANK_CONFIRMATION', messageFa: 'تراکنش هنوز از منبع معتبر بانکی تأیید نشده است؛ پس از بررسی امور مالی نهایی می‌شود.' };
}
