import type { FormSpec, Field } from './overlay-core';
// مختصات به pt روی صفحهٔ A4 فرم رسمی (از bbox متن PDF اصلی). دری = صفحه‌های ۱–۲، انگلیسی = صفحه‌های ۵–۶.
const T = (key: string, x1: number, x2: number, y: number, o: Partial<{ rtl: boolean; size: number }> = {}): Field => ({ kind: 'text', key, x1, x2, y, ...o });
const C = (key: string, is: string, x: number, y: number): Field => ({ kind: 'check', key, is, x, y });
const bg = (n: number) => `/official-forms/passport/p-${n}.png`;

// ---- دری (RTL): مقدار در سمت چپِ برچسب؛ ستون راست [345..], ستون چپ [121..] (ردیف‌های بخش ۱ کنار عکس) ----
const dari1: Field[] = [
  T('fileNo', 44, 118, 55, { rtl: false }), T('date', 484, 560, 55, { rtl: false }), T('mission', 34.5, 522.3, 167.4),
  T('surname', 345, 499.9, 219.9), T('firstName', 121, 324.6, 219.9),
  T('fatherName', 345, 540, 238.6), T('grandfatherName', 121, 300.6, 238.6),
  T('dob', 345, 505.3, 257.4),
  C('gender', 'male', 533.7, 269), C('gender', 'female', 504.2, 269),
  C('marital', 'single', 519.3, 287.7), C('marital', 'married', 485, 287.7), C('marital', 'divorced', 448.1, 287.7), C('marital', 'widowed', 402.5, 287.7),
  T('tazkiraNo', 345, 526.4, 315.5), T('passportNo', 121, 291.2, 315.5),
  T('nationality', 345, 538.5, 332.4), T('birthPlace', 121, 306.6, 332.4),
  T('occupation', 345, 545.6, 351.1), T('address', 121, 526.5, 369.9),
  T('phone', 345, 501.4, 388.6, { rtl: false }), T('email', 121, 316.8, 388.6, { rtl: false }),
  T('residenceCountry', 345, 510.3, 407.4), T('residencePermit', 121, 260.1, 407.4),
  T('height', 345, 519.5, 426.1), T('eyeColour', 121, 304.5, 426.1),
  T('hairColour', 345, 537.5, 444.9), T('otherNationality', 121, 240.9, 444.9),
  T('marks', 121, 507.8, 465.3),
  { kind: 'image', key: 'photo', x: 36, y: 186, w: 76, h: 95, fit: 'cover' },
  C('appType', 'new', 545.3, 497.6), C('appType', 'renew', 484.7, 497.6), C('appType', 'lost', 423.8, 497.6), C('appType', 'damaged', 382.4, 497.6),
  C('passportType', 'ordinary', 519.4, 516.4), C('passportType', 'political', 484.5, 516.4), C('passportType', 'special', 445.4, 516.4), C('passportType', 'service', 410.9, 516.4),
  T('jobTitle', 34.5, 437, 542.4),
  T('prevPassportNo', 300, 502.3, 583.6), T('prevIssuePlace', 34.5, 260, 583.6),
  T('prevIssueDate', 300, 528.4, 602.4), T('prevExpiry', 34.5, 259.4, 602.4),
  T('employer', 300, 539.4, 621.1), T('employerAddress', 34.5, 252, 621.1),
  C('criminal', 'yes', 494.6, 655.2), C('criminal', 'no', 449.8, 655.2),
  { kind: 'text', key: 'criminalDetails', x1: 40, x2: 556, y: 692, multiline: { y2: 722 } },
  T('guardianName', 300, 507.2, 748.6), T('guardianRelation', 34.5, 272.7, 748.6),
  T('guardianTazkira', 300, 526.4, 769.2), T('guardianPhone', 34.5, 232.2, 769.2),
];
const dari2: Field[] = [
  T('declName', 300, 526.8, 105.9), T('declDate', 34.5, 275.3, 105.9),
  { kind: 'image', key: 'signature', x: 224, y: 116, w: 335, h: 40 }, { kind: 'image', key: 'fingerprint', x: 38, y: 116, w: 170, h: 40 },
];

// ---- انگلیسی (LTR): مقدار پس از برچسب ----
const en5: Field[] = [
  T('fileNo', 487, 560, 55), T('date', 47, 120, 55), T('mission', 86, 560, 174.2),
  T('surname', 70.5, 252, 226.7), T('firstName', 302, 478, 226.7),
  T('fatherName', 89.4, 252, 245.4), T('grandfatherName', 336.4, 478, 245.4),
  T('dob', 126.8, 252, 264.2),
  C('gender', 'male', 67.5, 275.6), C('gender', 'female', 104.8, 275.6),
  C('marital', 'single', 90, 294.4), C('marital', 'married', 132.5, 294.4), C('marital', 'divorced', 180.6, 294.4), C('marital', 'widowed', 233.4, 294.4),
  T('tazkiraNo', 108.7, 252, 320.4), T('passportNo', 325.1, 478, 320.4),
  T('nationality', 77.2, 252, 339.2), T('birthPlace', 311.7, 478, 339.2),
  T('occupation', 79, 252, 357.9), T('address', 95.5, 478, 376.7),
  T('phone', 91.7, 252, 395.4), T('email', 284.4, 478, 395.4),
  T('residenceCountry', 112.8, 252, 414.2), T('residencePermit', 368.4, 478, 414.2),
  T('height', 80.7, 252, 432.9), T('eyeColour', 302.1, 478, 432.9),
  T('hairColour', 77.5, 252, 451.7), T('otherNationality', 352.7, 478, 451.7),
  T('marks', 135.1, 478, 470.4),
  { kind: 'image', key: 'photo', x: 486, y: 192, w: 76, h: 95, fit: 'cover' },
  C('appType', 'new', 57.6, 504.4), C('appType', 'renew', 128.4, 504.4), C('appType', 'lost', 223.4, 504.4), C('appType', 'damaged', 314.3, 504.4),
  C('passportType', 'ordinary', 89.8, 523.1), C('passportType', 'diplomatic', 141.9, 523.1), C('passportType', 'special', 201.7, 523.1), C('passportType', 'service', 248.3, 523.1),
  T('jobTitle', 169.8, 560, 549.2),
  T('prevPassportNo', 115.1, 298, 590.4), T('prevIssuePlace', 356.4, 560, 590.4),
  T('prevIssueDate', 75.3, 298, 609.2), T('prevExpiry', 348.4, 560, 609.2),
  T('employer', 72.3, 298, 627.9), T('employerAddress', 371.8, 560, 627.9),
  C('criminal', 'yes', 152.5, 661.9), C('criminal', 'no', 184.1, 661.9),
  { kind: 'text', key: 'criminalDetails', x1: 40, x2: 556, y: 692, multiline: { y2: 722 } },
  T('guardianName', 93.6, 298, 754.7), T('guardianRelation', 351.5, 560, 754.7),
  T('guardianTazkira', 108.7, 298, 773.4), T('guardianPhone', 360.9, 560, 773.4),
];
const en6: Field[] = [
  T('declName', 73.2, 298, 102.9), T('declDate', 324.8, 560, 102.9),
  { kind: 'image', key: 'signature', x: 38, y: 122, w: 336, h: 36 }, { kind: 'image', key: 'fingerprint', x: 392, y: 122, w: 166, h: 36 },
];

/** صفحه‌های ۳–۴ (پشتو) هنوز نقشه ندارند؛ تا آماده‌شدن، پس‌زمینهٔ خالی. */
export const PASSPORT_FORM: FormSpec = {
  code: 'PASSPORT', title: 'Passport Application · درخواست پاسپورت',
  pages: [{ bg: bg(1), fields: dari1, dir: 'rtl' }, { bg: bg(2), fields: dari2, dir: 'rtl' }, { bg: bg(3), fields: [], dir: 'rtl' }, { bg: bg(4), fields: [], dir: 'rtl' }, { bg: bg(5), fields: en5, dir: 'ltr' }, { bg: bg(6), fields: en6, dir: 'ltr' }],
};
export const PASSPORT_LANG_PAGES = { dari: [0, 1], pashto: [] as number[], english: [4, 5] } as const;
