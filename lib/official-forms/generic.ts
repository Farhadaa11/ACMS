// فرم درخواست آنلاین عمومی ACMS برای خدماتی که PDF رسمی نقشه‌دار ندارند.
// ⚠ این «فرم رسمی دولتی» نیست؛ فرم خود سامانه است که از اطلاعات ثبت‌شدهٔ متقاضی (و فیلدهای همان خدمت) پر می‌شود و همان گردش امضا/تولید PDF را طی می‌کند.
// فقط import type: بدون وابستگی زمان اجرا، تا مستقل قابل آزمون باشد.
import type { FormSpec, FormPage, Field } from './overlay-core';

export type GField = { key: string; label: string; type?: string };
export type GenericFormDef = { formCode: string; spec: FormSpec; langPages: Record<'dari' | 'english' | 'pashto', readonly number[]>; photo: 'NONE'; signature: 'REQUIRED'; generic: true };

const BG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const STANDARD: GField[] = [
  { key: 'fileNo', label: 'کد رهگیری' }, { key: 'date', label: 'تاریخ ثبت درخواست' }, { key: 'mission', label: 'نمایندگی' },
  { key: 'applicantName', label: 'نام و تخلص متقاضی' }, { key: 'fatherName', label: 'نام پدر' }, { key: 'nationality', label: 'تابعیت' },
  { key: 'residenceCountry', label: 'کشور محل اقامت' }, { key: 'residenceCity', label: 'شهر محل اقامت' }, { key: 'address', label: 'آدرس' },
  { key: 'phone', label: 'شماره تماس' }, { key: 'idNo', label: 'شمارهٔ تذکره / پاسپورت' },
];
const TOP = 120, BOTTOM = 780, ROW = 28, TALL = 70, SIG_BLOCK = 190;
const LX1 = 330, LX2 = 560, VX1 = 40, VX2 = 320;

/** فیلدهای اختصاصی خدمت را با بخش مشترک متقاضی ادغام می‌کند و در چند صفحهٔ A4 جا می‌دهد؛ بلوک امضا همیشه در صفحهٔ آخر است. */
export function genericFormDef(code: string, serviceFields: GField[] = []): GenericFormDef {
  const own = new Set(serviceFields.map(f => f.key));
  const rows = [...STANDARD.filter(f => !own.has(f.key)), ...serviceFields.filter(f => f.key !== 'signature' && f.key !== 'photo')];
  const pages: FormPage[] = [];
  let cur: Field[] = [], y = TOP;
  const header = (): Field[] => [
    { kind: 'label', text: 'فرم درخواست آنلاین خدمات کنسولی', x1: 40, x2: 560, y: 52, size: 15, bold: true, center: true },
    { kind: 'label', text: 'نوع خدمت', x1: LX1, x2: LX2, y: 90, size: 10 }, { kind: 'text', key: 'serviceTitle', x1: VX1, x2: VX2, y: 90, rtl: true, size: 10.5 },
    { kind: 'label', text: 'این فرم از اطلاعات ثبت‌شدهٔ متقاضی در سامانهٔ ACMS تولید شده است و فرم رسمی دولتی نیست.', x1: 40, x2: 560, y: 826, size: 7.5, center: true },
  ];
  const flush = () => { pages.push({ bg: BG, dir: 'rtl', fields: [...header(), ...cur] }); cur = []; y = TOP; };
  for (const f of rows) {
    const tall = f.type === 'textarea', h = tall ? TALL : ROW;
    if (y + h > BOTTOM) flush();
    cur.push({ kind: 'label', text: f.label, x1: LX1, x2: LX2, y: y + 14, size: 9.5, rule: true });
    cur.push(tall ? { kind: 'text', key: f.key, x1: VX1, x2: VX2, y: y + 2, rtl: true, size: 9, multiline: { y2: y + TALL - 4 } } : { kind: 'text', key: f.key, x1: VX1, x2: VX2, y: y + 14, rtl: true, size: 9.5 });
    y += h;
  }
  if (y + SIG_BLOCK > BOTTOM) flush();
  cur.push({ kind: 'label', text: 'اقرار: صحت اطلاعات فوق را تأیید می‌کنم.', x1: 40, x2: 560, y: y + 20, size: 10, bold: true });
  cur.push({ kind: 'label', text: 'نام اقرارکننده', x1: LX1, x2: LX2, y: y + 50, size: 9.5, rule: true }, { kind: 'text', key: 'declName', x1: VX1, x2: VX2, y: y + 50, rtl: true, size: 9.5 });
  cur.push({ kind: 'label', text: 'تاریخ امضا', x1: LX1, x2: LX2, y: y + 78, size: 9.5, rule: true }, { kind: 'text', key: 'declDate', x1: VX1, x2: VX2, y: y + 78, rtl: true, size: 9.5 });
  cur.push({ kind: 'label', text: 'امضا', x1: LX1, x2: LX2, y: y + 108, size: 9.5 }, { kind: 'image', key: 'signature', x: 120, y: y + 94, w: 190, h: 70, fit: 'contain' });
  flush();
  const all = pages.map((_, i) => i);
  return { formCode: 'generic_' + code.toLowerCase(), spec: { code: 'generic_' + code.toLowerCase(), title: 'فرم درخواست آنلاین خدمات کنسولی', pages }, langPages: { dari: all, pashto: all, english: all }, photo: 'NONE', signature: 'REQUIRED', generic: true };
}
