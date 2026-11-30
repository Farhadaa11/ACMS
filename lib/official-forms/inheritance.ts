import type { FormSpec, Field, TableCol } from './overlay-core';
// فرم رسمی «درخواست وراثت‌نامه» (08). مختصات (pt) از خود PDF رسمی اندازه‌گیری شده‌اند (خطوط نقطه‌چین و شبکهٔ جدول‌ها)؛ صفحهٔ ۲/۶ (مدارک لازم و «برای استفادهٔ رسمی») عمداً خالی می‌ماند.
// دری = صفحه‌های ۱–۲، پشتو = ۳–۴ (نقشه ندارد)، انگلیسی = ۵–۶.
const T = (key: string, x1: number, x2: number, y: number, o: Partial<{ rtl: boolean; size: number }> = {}): Field => ({ kind: 'text', key, x1, x2, y, ...o });
const bg = (n: number) => `/official-forms/inheritance_certificate/p-${n}.png`;

// ستون‌های جدول (کلیدها بین زبان‌ها مشترک)
const heirCols = (xs: number[], order: [string, string][]): TableCol[] => order.map(([key, label], i) => ({ key, label, x1: Math.min(xs[i], xs[i + 1]), x2: Math.max(xs[i], xs[i + 1]) }));
// دری (راست→چپ): نام، نسبت، جنسیت، سن، تذکره/پاسپورت
const heirsFa = heirCols([561.5, 447, 377, 292.5, 244.5, 34.5], [['name', 'نام و تخلص'], ['relation', 'نسبت'], ['gender', 'جنسیت'], ['age', 'سن'], ['idNo', 'شمارهٔ تذکره / پاسپورت']]);
const witFa = heirCols([561.5, 469.5, 407, 238.5, 83, 34.5], [['name', 'نام و تخلص'], ['father', 'نام پدر'], ['idNo', 'شمارهٔ تذکره / پاسپورت'], ['phone', 'شمارهٔ تماس / موبایل']]);
// انگلیسی (چپ→راست): Full name, Relationship, Gender, Age, Taskira/passport
const heirsEn = heirCols([34.5, 129.5, 247.5, 322.5, 369, 561.5], [['name', 'Full name'], ['relation', 'Relationship'], ['gender', 'Gender'], ['age', 'Age'], ['idNo', 'Taskira / passport no.']]);
const witEn = heirCols([34.5, 111, 219, 373.5, 484.5, 561.5], [['name', 'Full name'], ['father', "Father's name"], ['idNo', 'Taskira / passport no.'], ['phone', 'Phone / mobile']]);

const fa1: Field[] = [
  T('fileNo', 45.5, 113.5, 56.2, { rtl: false }), T('date', 483, 551, 56.2, { rtl: false }), T('mission', 34.5, 521.5, 167.2),
  // ۱ مشخصات متوفی (ستون راست: نام/پدرکلان/تاریخ وفات/سند وفات؛ ستون چپ: پدر/تذکره/محل وفات/نشانی)
  T('deceasedName', 303.5, 527, 219.8), T('deceasedFather', 34.5, 270.5, 219.8),
  T('deceasedGrandfather', 303.5, 527, 238.8), T('deceasedTazkira', 34.5, 257, 238.8),
  T('deathDate', 303.5, 528.5, 257.2, { rtl: false }), T('deathPlace', 34.5, 260, 257.2),
  T('deathCertNo', 303.5, 514, 276.2, { rtl: false }), T('deceasedAddress', 34.5, 236.5, 276.2),
  // ۲ مشخصات متقاضی
  T('applicantName', 303.5, 527, 317.2), T('applicantFather', 34.5, 270.5, 317.2),
  T('applicantDob', 303.5, 505, 336.2, { rtl: false }), T('applicantId', 34.5, 227, 336.2, { rtl: false }),
  T('applicantAddress', 34.5, 526, 354.8),
  T('applicantPhone', 303.5, 501.5, 373.8, { rtl: false }), T('relationToDeceased', 34.5, 272.5, 373.8),
  // ۳ ورثه (۶ ردیف: ۴۱۳–۵۰۳، ارتفاع ۱۵)
  { kind: 'table', key: 'heirs', title: 'فهرست ورثه', top: 413, rowH: 15, rows: 6, cols: heirsFa },
  // ۴ ترکه و شاهدان
  { kind: 'text', key: 'estate', x1: 40, x2: 556, y: 545, multiline: { y2: 570 } },
  { kind: 'table', key: 'witnesses', title: 'شاهدان', top: 588, rowH: 15, rows: 2, cols: witFa },
  // ۵ اقرار و امضا
  T('declName', 303.5, 527, 699.8), T('declDate', 34.5, 275, 699.8, { rtl: false }),
  { kind: 'image', key: 'signature', x: 223, y: 708, w: 335, h: 42 }, { kind: 'image', key: 'fingerprint', x: 38, y: 708, w: 170, h: 42 },
];
const en1: Field[] = [
  T('date', 45.5, 113.5, 56.2), T('fileNo', 483, 551, 56.2), T('mission', 86, 561.5, 173.2),
  T('deceasedName', 72.5, 293, 225.8), T('deceasedFather', 358.5, 561.5, 225.8),
  T('deceasedGrandfather', 110, 293, 244.8), T('deceasedTazkira', 378, 561.5, 244.8),
  T('deathDate', 87, 293, 263.2), T('deathPlace', 358.5, 561.5, 263.2),
  T('deathCertNo', 111, 293, 282.2), T('deceasedAddress', 389, 561.5, 282.2),
  T('applicantName', 72.5, 293, 323.2), T('applicantFather', 358.5, 561.5, 323.2),
  T('applicantDob', 126.5, 293, 342.2), T('applicantId', 383, 561.5, 342.2),
  T('applicantAddress', 95, 561.5, 360.8),
  T('applicantPhone', 91.5, 293, 379.8), T('relationToDeceased', 351, 561.5, 379.8),
  { kind: 'table', key: 'heirs', title: 'List of heirs', top: 418.5, rowH: 15, rows: 6, cols: heirsEn },
  { kind: 'text', key: 'estate', x1: 40, x2: 556, y: 545, multiline: { y2: 570 } },
  { kind: 'table', key: 'witnesses', title: 'Witnesses', top: 591.5, rowH: 15, rows: 2, cols: witEn },
  T('declName', 72.5, 293, 700.8), T('declDate', 324.5, 561.5, 700.8),
  { kind: 'image', key: 'signature', x: 39, y: 709, w: 333, h: 42 }, { kind: 'image', key: 'fingerprint', x: 391, y: 709, w: 168, h: 42 },
];

export const INHERITANCE_FORM: FormSpec = {
  code: 'inheritance_certificate', title: 'درخواست وراثت‌نامه / Inheritance Certificate Application',
  pages: [
    { bg: bg(1), dir: 'rtl', fields: fa1 }, { bg: bg(2), dir: 'rtl', fields: [] },
    { bg: bg(3), dir: 'rtl', fields: [] }, { bg: bg(4), dir: 'rtl', fields: [] }, // پشتو: نقشه ندارد
    { bg: bg(5), dir: 'ltr', fields: en1 }, { bg: bg(6), dir: 'ltr', fields: [] },
  ],
};
export const INHERITANCE_PAGES = { dari: [0, 1], pashto: [2, 3], english: [4, 5] } as const;
