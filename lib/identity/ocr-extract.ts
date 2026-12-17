/**
 * Structured extraction from OCR lines (pure, unit-testable).
 * Raw OCR text stays server-side; callers decide what citizens may see
 * (comparison results + messages, never other people's values).
 * A field is only trusted when its confidence clears the configured
 * threshold; low-confidence critical fields route to manual review.
 */
import { parseTd3, expiryStatus, type MrzResult } from './mrz';
import type { OcrLine } from './ocr-client';

export interface ExtractedField {
  name: string;
  value: string;
  normalized?: string;
  confidence: number;
  source: 'MRZ' | 'VISUAL' | 'LABEL' | 'REGEX';
}
export type Readability = 'GOOD' | 'POOR' | 'UNREADABLE' | 'UNKNOWN';
export interface ExtractOutcome {
  fields: ExtractedField[];
  classification: { category: string; confidence: number };
  mrz?: MrzResult & { raw: string[] };
  readability: Readability;
  meanConfidence: number;
  manualReview: boolean;
}

export const CRITICAL_FIELDS = new Set([
  'documentNumber', 'birthDate', 'expiryDate', 'amount', 'traceNumber', 'paymentDate',
]);

export function ocrThresholds(env: NodeJS.ProcessEnv = process.env): { min: number; critical: number } {
  const parse = (v: string | undefined, dflt: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 && n <= 1 ? n : dflt;
  };
  const min = parse(env.ACMS_OCR_MIN_CONFIDENCE, 0.55);
  const critical = Math.max(min, parse(env.ACMS_OCR_CRITICAL_CONFIDENCE, 0.75));
  return { min, critical };
}

/** Persian/Arabic digits -> Latin digits; NFKC folding. */
export function normalizeDigits(s: string): string {
  return String(s ?? '')
    .normalize('NFKC')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** Conservative Persian/Arabic folding (no semantic changes to values). */
export function normalizeFaText(s: string): string {
  return String(s ?? '')
    .normalize('NFKC')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ـ/g, '')
    .replace(/‌/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Aggressive key for name equality: folded, lowercased, punctuation removed.
 *  Equality on this key is exact — similar-looking names still mismatch. */
export function nameKey(s: string): string {
  return normalizeDigits(normalizeFaText(s))
    .toLocaleLowerCase('fa')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\s\-_/.,،؛:()[\]]/g, '');
}

/** Document-number key: digits-normalized, uppercase alphanumerics only. */
export function numberKey(s: string): string {
  return normalizeDigits(String(s ?? '')).normalize('NFKC').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

const MONTHS_EN: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
};

/** Jalali (Persian calendar) -> Gregorian ISO date. Standard arithmetic
 *  (jalaali algorithm, 33-year cycle break points). Returns null when the
 *  input is not a plausible Jalali date. */
export function jalaliToGregorian(isoLike: string): string | null {
  const m = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/.exec(isoLike.trim());
  if (!m) return null;
  const jy = Number(m[1]);
  const jm = Number(m[2]);
  const jd = Number(m[3]);
  if (jy < 1200 || jy > 1600 || jm < 1 || jm > 12 || jd < 1) return null;
  const maxDay = jm <= 6 ? 31 : 30;
  if (jd > maxDay) return null;
  // jalaali-js algorithm (same proven implementation as lib/payment-receipt-ocr-core.ts):
  const jdiv = (a: number, b: number) => Math.trunc(a / b);
  const jmod = (a: number, b: number) => a - Math.trunc(a / b) * b;
  const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  let gy = jy + 621;
  let leapJ = -14;
  let jp = breaks[0];
  let jump = 0;
  for (let i = 1; i < breaks.length; i += 1) {
    const jmB = breaks[i];
    jump = jmB - jp;
    if (jy < jmB) break;
    leapJ += jdiv(jump, 33) * 8 + jdiv(jmod(jump, 33), 4);
    jp = jmB;
  }
  let n = jy - jp;
  leapJ += jdiv(n, 33) * 8 + jdiv(jmod(n, 33) + 3, 4);
  if (jmod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = jdiv(gy, 4) - jdiv((jdiv(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + jdiv(jump + 4, 33) * 33;
  let leap = jmod(jmod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  if (jm === 12 && jd === 30 && leap !== 0) return null;
  // Julian day number of the Jalali date, then Gregorian — verbatim jalaali-js
  // helpers as in lib/payment-receipt-ocr-core.ts (g2d/d2g):
  const g2d = (y: number, mo: number, d: number) => {
    let t = jdiv((y + jdiv(mo - 8, 6) + 100100) * 1461, 4) + jdiv(153 * jmod(mo + 9, 12) + 2, 5) + d - 34840408;
    t = t - jdiv(jdiv(y + 100100 + jdiv(mo - 8, 6), 100) * 3, 4) + 752;
    return t;
  };
  const jdn = g2d(gy, 3, march) + (jm - 1) * 31 - jdiv(jm, 7) * (jm - 7) + jd - 1;
  let j = 4 * jdn + 139361631;
  j += jdiv(jdiv(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i1 = jdiv(jmod(j, 1461), 4) * 5 + 308;
  const gd = jdiv(jmod(i1, 153), 5) + 1;
  const gm = jmod(jdiv(i1, 153), 12) + 1;
  const gyOut = jdiv(j, 1461) - 100100 + jdiv(8 - gm, 6);
  const p = (v: number) => String(v).padStart(2, '0');
  return `${gyOut}-${p(gm)}-${p(gd)}`;
}

/** Parse common printed date formats to ISO (Gregorian). Jalali-looking
 *  years (1200-1600 with / separators) are converted via jalaliToGregorian. */
export function parsePrintedDate(raw: string): string | null {
  const s = normalizeDigits(String(raw ?? '')).trim().toUpperCase().replace(/[,]/g, ' ');
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) {
    const [, y, mo, d] = m;
    const iso = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    return Number.isNaN(Date.parse(iso)) ? null : iso;
  }
  m = /^(\d{1,2})\s+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s+(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${String(MONTHS_EN[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(s);
  if (m) {
    const year = Number(m[3]);
    if (year >= 1200 && year <= 1600) return jalaliToGregorian(`${m[3]}/${m[2]}/${m[1]}`);
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  m = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/.exec(s);
  if (m) {
    const year = Number(m[1]);
    if (year >= 1900) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    if (year >= 1200 && year <= 1600) return jalaliToGregorian(s.replace(/-/g, '/'));
    return null;
  }
  return null;
}

export function readabilityFromBlur(blurScore: number | undefined): Readability {
  if (blurScore === undefined || !Number.isFinite(blurScore)) return 'UNKNOWN';
  if (blurScore < 15) return 'UNREADABLE';
  if (blurScore < 80) return 'POOR';
  return 'GOOD';
}

function meanConf(lines: OcrLine[]): number {
  const vals = lines.filter((l) => l.text.trim()).map((l) => l.confidence);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
}

export function classifyDocument(lines: OcrLine[]): { category: string; confidence: number } {
  const text = normalizeDigits(lines.map((l) => l.text).join('\n'));
  const fa = normalizeFaText(text);
  const scores: Record<string, number> = { PASSPORT: 0, TAZKIRA: 0, AMAYESH: 0, PAYMENT_RECEIPT: 0 };
  if (/P<[A-Z]{3}</.test(text.replace(/\s+/g, '')) && (text.match(/</g) || []).length >= 10) scores.PASSPORT += 3;
  if (/PASSPORT|پاسپورت/i.test(text) || /پاسپورت/.test(fa)) scores.PASSPORT += 2;
  if (/surname/i.test(text)) scores.PASSPORT += 1;
  if (/تذکره|تذكره/.test(fa)) scores.TAZKIRA += 3;
  if (/نام پدر/.test(fa)) scores.TAZKIRA += 1;
  if (/\b\d{12}\b/.test(text)) scores.TAZKIRA += 1;
  if (/آمایش/.test(fa)) scores.AMAYESH += 3;
  if (/کارت آمایش|شماره کارت/.test(fa)) scores.AMAYESH += 2;
  if (/RECEIPT|رسید/.test(text) || /رسید/.test(fa)) scores.PAYMENT_RECEIPT += 2;
  if (/trace|tracking|پیگیری|پیگيری/i.test(fa) || /trace/i.test(text)) scores.PAYMENT_RECEIPT += 2;
  if (/amount|مبلغ/i.test(fa) || /amount/i.test(text)) scores.PAYMENT_RECEIPT += 1;
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [top, second] = ranked;
  if (!top || top[1] === 0 || top[1] <= (second?.[1] ?? 0)) return { category: 'UNKNOWN', confidence: 0 };
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  return { category: top[0], confidence: total ? top[1] / total : 0 };
}

function lineConf(lines: OcrLine[], idx: number): number {
  return lines[idx]?.confidence ?? 0;
}

/** MRZ candidates: long uppercase alnum/< lines (OCR '|' treated as '<',
 *  a documented confusable in the separator run). */
function mrzCandidates(lines: OcrLine[]): { idx: number; text: string }[] {
  const out: { idx: number; text: string }[] = [];
  lines.forEach((l, idx) => {
    const t = l.text.toUpperCase().replace(/\s+/g, '').replace(/\|/g, '<');
    if (/^[A-Z0-9<]{30,48}$/.test(t) && t.includes('<')) out.push({ idx, text: t });
  });
  return out;
}

export function tryParseMrz(lines: OcrLine[]): (MrzResult & { raw: string[] }) | undefined {
  const cands = mrzCandidates(lines);
  if (cands.length < 2) return undefined;
  const pairs: [typeof cands[0], typeof cands[1]][] = [];
  for (let i = 0; i + 1 < cands.length; i += 1) pairs.push([cands[i], cands[i + 1]]);
  pairs.push([cands[cands.length - 2], cands[cands.length - 1]]);
  for (const [a, b] of pairs) {
    const r = parseTd3([a.text, b.text]);
    if (r.ok || (a.text.length === 44 && b.text.length === 44)) return { ...r, raw: [a.text, b.text] };
  }
  return undefined;
}

function visualLine(lines: OcrLine[], re: RegExp): { value: string; confidence: number } | undefined {
  for (let i = 0; i < lines.length; i += 1) {
    const t = normalizeDigits(lines[i].text);
    const m = re.exec(t);
    if (m) return { value: m[1].trim(), confidence: lines[i].confidence };
  }
  return undefined;
}

function extractPassport(lines: OcrLine[]): { fields: ExtractedField[]; mrz?: ExtractOutcome['mrz'] } {
  const fields: ExtractedField[] = [];
  const push = (name: string, value: string | undefined, confidence: number, source: ExtractedField['source'], normalized?: string) => {
    if (!value) return;
    const v = String(value).trim();
    if (!v || fields.some((f) => f.name === name)) return;
    fields.push({ name, value: v.slice(0, 180), normalized, confidence, source });
  };
  const surnameV = visualLine(lines, /surname\s*[:\-]?\s*(.+)$/i);
  const givenV = visualLine(lines, /given names?\s*[:\-]?\s*(.+)$/i);
  push('surname', surnameV?.value, surnameV?.confidence ?? 0, 'VISUAL');
  push('givenNames', givenV?.value, givenV?.confidence ?? 0, 'VISUAL');
  const fullFromVisual = [givenV?.value, surnameV?.value].filter(Boolean).join(' ');
  if (fullFromVisual) {
    push('fullName', fullFromVisual, Math.min(givenV?.confidence ?? 1, surnameV?.confidence ?? 1), 'VISUAL');
  }
  const docV = visualLine(lines, /(?:document|passport)\s*(?:no|number)\s*[:\-]?\s*([A-Za-z0-9]+)/i);
  push('documentNumber', docV?.value, docV?.confidence ?? 0, 'VISUAL', docV?.value ? numberKey(docV.value) : undefined);
  const natV = visualLine(lines, /nationality\s*[:\-]?\s*(.+)$/i);
  push('nationality', natV?.value, natV?.confidence ?? 0, 'VISUAL');
  const sexV = visualLine(lines, /\bsex\s*[:\-]?\s*([MF])\b/i);
  push('sex', sexV?.value, sexV?.confidence ?? 0, 'VISUAL');
  const dobV = visualLine(lines, /date of birth\s*[:\-]?\s*(.+)$/i);
  if (dobV) {
    const iso = parsePrintedDate(dobV.value);
    push('birthDate', iso ?? dobV.value, dobV.confidence, 'VISUAL', iso ?? undefined);
  }
  const expV = visualLine(lines, /(?:date of expiry|expiry date)\s*[:\-]?\s*(.+)$/i);
  if (expV) {
    const iso = parsePrintedDate(expV.value);
    push('expiryDate', iso ?? expV.value, expV.confidence, 'VISUAL', iso ?? undefined);
  }
  const pobV = visualLine(lines, /place of birth\s*[:\-]?\s*(.+)$/i);
  push('birthPlace', pobV?.value, pobV?.confidence ?? 0, 'VISUAL');

  const mrz = tryParseMrz(lines);
  if (mrz) {
    const cands = mrzCandidates(lines);
    const mrzConf = Math.min(...mrz.raw.map((raw) => cands.find((c) => c.text === raw)?.idx ?? -1).filter((i) => i >= 0).map((i) => lineConf(lines, i)), 1);
    if (mrz.ok) {
      // Machine-verified MRZ only supplements missing visual fields.
      const setIfAbsent = (name: string, value?: string, normalized?: string) => {
        if (value && !fields.some((f) => f.name === name)) push(name, value, mrzConf, 'MRZ', normalized);
      };
      setIfAbsent('documentNumber', mrz.docNumber, mrz.docNumber ? numberKey(mrz.docNumber) : undefined);
      setIfAbsent('nationality', mrz.nationality === 'AFG' ? 'AFG' : mrz.nationality);
      setIfAbsent('birthDate', mrz.birthDate, mrz.birthDate);
      setIfAbsent('expiryDate', mrz.expiryDate, mrz.expiryDate);
      setIfAbsent('sex', mrz.sex && mrz.sex !== '<' ? mrz.sex : undefined);
      setIfAbsent('surname', mrz.surname);
      setIfAbsent('givenNames', mrz.givenNames);
      if (!fields.some((f) => f.name === 'fullName') && (mrz.givenNames || mrz.surname)) {
        push('fullName', [mrz.givenNames, mrz.surname].filter(Boolean).join(' '), mrzConf, 'MRZ');
      }
    }
  }
  return { fields, mrz };
}

const TAZKIRA_LABELS: { keywords: string[]; field: string }[] = [
  { keywords: ['نام پدرکلان', 'نام پدربزرگ', 'پدرکلان'], field: 'grandfatherName' },
  { keywords: ['نام پدر'], field: 'fatherName' },
  { keywords: ['شماره تذکره', 'شماره تذکره الکترونیکی', 'رقم تذکره'], field: 'documentNumber' },
  { keywords: ['شماره کارت آمایش', 'شماره کارت', 'شماره آمایش'], field: 'documentNumber' },
  { keywords: ['تاریخ اعتبار', 'تاریخ انقضا', 'تاريخ اعتبار', 'تاريخ انقضا'], field: 'expiryDate' },
  { keywords: ['تاریخ تولد', 'تاريخ تولد'], field: 'birthDate' },
  { keywords: ['محل تولد'], field: 'birthPlace' },
  { keywords: ['تابعیت', 'تابعيت'], field: 'nationality' },
  { keywords: ['جنسیت'], field: 'sex' },
  { keywords: ['نام'], field: 'fullName' },
];

function tazkiraFieldForLabel(normalizedLine: string): string | undefined {
  for (const { keywords, field } of TAZKIRA_LABELS) {
    if (keywords.some((k) => normalizedLine === k || normalizedLine.startsWith(k + ' ') || normalizedLine.startsWith(k + ':'))) return field;
  }
  return undefined;
}

function extractTazkira(lines: OcrLine[]): ExtractedField[] {
  const fields: ExtractedField[] = [];
  const seen = new Set<string>();
  const add = (field: string, valueRaw: string, confidence: number) => {
    if (seen.has(field)) return;
    seen.add(field);
    const value = normalizeDigits(normalizeFaText(valueRaw));
    if (!value) return;
    let normalized: string | undefined;
    if (field === 'documentNumber') normalized = value.replace(/[^0-9A-Za-z]/g, '');
    if (field === 'birthDate' || field === 'expiryDate') normalized = parsePrintedDate(value) ?? undefined;
    fields.push({
      name: field,
      value: value.slice(0, 180),
      normalized,
      confidence,
      source: 'LABEL',
    });
  };

  const withBox = lines.filter((l) => l.bbox);
  const useRows = lines.length > 0 && withBox.length >= Math.ceil(lines.length * 0.6);

  const handleRow = (row: OcrLine[]) => {
    // Inline "label : value" in a single line.
    for (const l of row) {
      const t = normalizeFaText(l.text);
      const colon = t.indexOf(':');
      if (colon > 0) {
        const f = tazkiraFieldForLabel(t.slice(0, colon).trim());
        if (f) add(f, t.slice(colon + 1), l.confidence);
      }
    }
    if (fields.length && row.length === 1) return;
    let label: OcrLine | undefined;
    let labelField: string | undefined;
    for (const l of row) {
      const f = tazkiraFieldForLabel(normalizeFaText(l.text));
      if (f && (!labelField || normalizeFaText(l.text).length < normalizeFaText(label!.text).length)) {
        label = l;
        labelField = f;
      }
    }
    if (!label || !labelField) return;
    const values = row.filter((l) => l !== label);
    if (!values.length) return;
    const value = values.map((l) => l.text).join(' ');
    const conf = Math.min(...values.map((l) => l.confidence), label.confidence);
    add(labelField, value, conf);
  };

  if (useRows) {
    const sorted = [...lines].sort((a, b) => ((a.bbox?.y ?? 0) - (b.bbox?.y ?? 0)) || ((b.bbox?.x ?? 0) - (a.bbox?.x ?? 0)));
    const rows: OcrLine[][] = [];
    for (const l of sorted) {
      const cy = (l.bbox?.y ?? 0) + (l.bbox?.h ?? 0) / 2;
      const last = rows[rows.length - 1];
      const lastCy = last ? (last[0].bbox?.y ?? 0) + (last[0].bbox?.h ?? 0) / 2 : Number.NaN;
      if (last && Math.abs(cy - lastCy) <= Math.max(12, (l.bbox?.h ?? 20) * 0.6)) last.push(l);
      else rows.push([l]);
    }
    for (const row of rows) handleRow(row);
  } else {
    // Sequential fallback (label line followed by value line) for box-less input.
    for (let i = 0; i < lines.length; i += 1) {
      const t = normalizeFaText(lines[i].text);
      const colon = t.indexOf(':');
      if (colon > 0) {
        const f = tazkiraFieldForLabel(t.slice(0, colon).trim());
        if (f) add(f, t.slice(colon + 1), lines[i].confidence);
        continue;
      }
      const f = tazkiraFieldForLabel(t);
      if (f && i + 1 < lines.length && !fields.some((x) => x.name === f)) {
        add(f, lines[i + 1].text, Math.min(lines[i].confidence, lines[i + 1].confidence));
        i += 1;
      }
    }
  }
  return fields;
}

export function extractReceiptFields(lines: OcrLine[]): ExtractedField[] {
  const fields: ExtractedField[] = [];
  const push = (name: string, v: { value: string; confidence: number } | undefined, normalized?: string) => {
    if (!v || fields.some((f) => f.name === name)) return;
    fields.push({ name, value: v.value.slice(0, 180), normalized, confidence: v.confidence, source: 'REGEX' });
  };
  const amount = visualLine(lines, /(?:amount|مبلغ)\s*[:\-]?\s*([0-9۰-۹٠-٩,\.]+)\s*(IRR|IRT|ریال|تومان)?/i);
  if (amount) {
    push('amount', { value: normalizeDigits(amount.value), confidence: amount.confidence });
    const cur = /(IRR|IRT|ریال|تومان)/i.exec(lines.map((l) => l.text).join(' '));
    if (cur) push('amountCurrency', { value: cur[1].toUpperCase() === 'ریال' ? 'IRR' : cur[1].toUpperCase() === 'تومان' ? 'IRT' : cur[1].toUpperCase(), confidence: amount.confidence });
  }
  const date = visualLine(lines, /(?:date|تاریخ)\s*[:\-]?\s*([0-9۰-۹٠-٩\/\.\-: ]{8,24})/i);
  if (date) {
    const iso = parsePrintedDate(date.value.trim());
    push('paymentDate', { value: (iso ?? normalizeDigits(date.value)).trim(), confidence: date.confidence }, iso ?? undefined);
  }
  const trace = visualLine(lines, /(?:trace|tracking|reference|پیگیری|مرجع)\s*(?:number|no|شماره)?\s*[:\-]?\s*([A-Za-z0-9\-]{4,})/i);
  if (trace) push('traceNumber', { value: normalizeDigits(trace.value), confidence: trace.confidence }, numberKey(trace.value));
  const bank = visualLine(lines, /(?:bank|بانک)\s*[:\-]?\s*(.+)$/i);
  push('bankName', bank);
  const payer = visualLine(lines, /(?:payer|پرداخت‌کننده|پرداخت کننده)\s*[:\-]?\s*(.+)$/i);
  push('payerName', payer);
  const bene = visualLine(lines, /(?:beneficiary|ذینفع|گیرنده)\s*[:\-]?\s*(.+)$/i);
  push('beneficiary', bene);
  return fields;
}

/**
 * Dispatch structured extraction by declared/documented type.
 * `documentType` may be a declared category (PASSPORT, TAZKIRA, ...);
 * classification only fills gaps for OTHER/UNKNOWN declarations.
 */
export function extractFields(
  lines: OcrLine[],
  documentType: string,
  opts: { blurScore?: number; paperTazkira?: boolean } = {},
): ExtractOutcome {
  const declared = String(documentType || '').toUpperCase();
  const classification = classifyDocument(lines);
  let fields: ExtractedField[] = [];
  let mrz: ExtractOutcome['mrz'];
  let manualReview = false;

  const wantPassport = declared.includes('PASSPORT') || (declared === 'OTHER' && classification.category === 'PASSPORT');
  const wantTazkira = declared.includes('TAZKIRA') || (declared === 'OTHER' && classification.category === 'TAZKIRA');
  const wantAmayesh = declared.includes('AMAYESH') || declared.includes('ASYLUM') || (declared === 'OTHER' && classification.category === 'AMAYESH');
  const wantReceipt = declared.includes('RECEIPT') || (declared === 'OTHER' && classification.category === 'PAYMENT_RECEIPT');

  if (wantPassport) {
    const r = extractPassport(lines);
    fields = r.fields;
    mrz = r.mrz;
    if (mrz && !mrz.ok) manualReview = true;
  } else if (wantTazkira || wantAmayesh) {
    fields = extractTazkira(lines);
  } else if (wantReceipt) {
    fields = extractReceiptFields(lines);
  } else {
    // Unknown/other documents: try passport MRZ, then tazkira labels, then receipt labels.
    const r = extractPassport(lines);
    if (r.mrz) {
      fields = r.fields;
      mrz = r.mrz;
      if (!mrz.ok) manualReview = true;
    } else {
      fields = extractTazkira(lines);
      if (!fields.length) fields = extractReceiptFields(lines);
    }
  }

  const { critical } = ocrThresholds();
  if (opts.paperTazkira || declared === 'PAPER_TAZKIRA') {
    // Handwritten/old paper tazkira: any critical field below the critical
    // threshold must go to a human; extracted values are never auto-trusted.
    if (fields.some((f) => CRITICAL_FIELDS.has(f.name) && f.confidence < critical)) manualReview = true;
    if (!fields.some((f) => (f.name === 'documentNumber' || f.name === 'fullName') && f.confidence >= critical)) manualReview = true;
  }

  return {
    fields,
    classification,
    mrz,
    readability: readabilityFromBlur(opts.blurScore),
    meanConfidence: meanConf(lines),
    manualReview,
  };
}

/** Field acceptance: critical fields need the higher threshold, others the
 *  standard one. Returns the subset safe to expose as flat citizen data. */
export function acceptedFields(fields: ExtractedField[], env: NodeJS.ProcessEnv = process.env): ExtractedField[] {
  const { min, critical } = ocrThresholds(env);
  return fields.filter((f) => f.confidence >= (CRITICAL_FIELDS.has(f.name) ? critical : min));
}

export function fieldConfidenceVerdict(field: ExtractedField, env: NodeJS.ProcessEnv = process.env): 'OK' | 'LOW_CONFIDENCE' {
  const { min, critical } = ocrThresholds(env);
  const need = CRITICAL_FIELDS.has(field.name) ? critical : min;
  return field.confidence >= need ? 'OK' : 'LOW_CONFIDENCE';
}

export { expiryStatus };
