// Stage 40: مدیریت‌های جدید کنسولی و قوانین آن‌ها. هستهٔ خالص (بدون پایگاه داده) تا هم API و هم تست از یک منبع استفاده کنند.
// هر قانون در سمت سرور اجرا می‌شود؛ فرم مرورگر فقط راهنماست.

/** خدماتی که بدون نوبت حضوری ثبت نهایی نمی‌شوند (تشخیص چهره + اثر انگشت در روز نوبت). */
export const APPOINTMENT_REQUIRED_SERVICES = [
  'PASSPORT', 'POWER_OF_ATTORNEY', 'TAZKIRA_ABSENTEE', 'IDENTITY_VERIFY', 'IDENTITY_VERIFY_SPECIAL',
] as const;
export const requiresAppointment = (serviceCode: string) =>
  (APPOINTMENT_REQUIRED_SERVICES as readonly string[]).includes(serviceCode);

/** مدیریت‌های هر مرکز. کد = Department.code؛ serviceCodes = خدمات همان مدیریت. */
export const UNIT_CATALOG = [
  { code: 'PASSPORT', title: 'مدیریت پاسپورت', serviceCodes: ['PASSPORT'] },
  { code: 'IDENTITY_VERIFY', title: 'مدیریت تثبیت هویت', serviceCodes: ['IDENTITY_VERIFY'] },
  { code: 'IDENTITY_VERIFY_SPECIAL', title: 'مدیریت تثبیت هویت ویژه', serviceCodes: ['IDENTITY_VERIFY_SPECIAL'] },
  { code: 'TAZKIRA_ABSENTEE', title: 'مدیریت تذکره غیابی', serviceCodes: ['TAZKIRA_ABSENTEE'] },
  { code: 'POWER_OF_ATTORNEY', title: 'مدیریت وکالت‌ها', serviceCodes: ['POWER_OF_ATTORNEY'] },
  { code: 'STUDENT', title: 'مدیریت دانشجویی', serviceCodes: ['STUDENT', 'STUDENT_TRAVEL_DOC'] },
] as const;

/**
 * مسیرهای نوبت بین مراکز: مرکز مبدأ ← مرکز مقصد برای هر خدمت. نوبت همیشه از ظرفیت و ساعت کاری مرکز مقصد خوانده می‌شود.
 * مشهد: نوبت پاسپورت و تثبیت هویت (عادی و ویژه) را خودش می‌دهد. زاهدان برای مشهد نوبت می‌دهد.
 */
export type AppointmentRoute = { from: string; to: string; serviceCode: string };
export const DEFAULT_APPOINTMENT_ROUTES: AppointmentRoute[] = [
  ...['PASSPORT', 'IDENTITY_VERIFY', 'IDENTITY_VERIFY_SPECIAL'].map(s => ({ from: 'MHD', to: 'MHD', serviceCode: s })),
  ...['PASSPORT', 'IDENTITY_VERIFY', 'IDENTITY_VERIFY_SPECIAL'].map(s => ({ from: 'ZAH', to: 'MHD', serviceCode: s })),
];

export function resolveAppointmentCenter(fromCode: string, serviceCode: string, routes: AppointmentRoute[] = DEFAULT_APPOINTMENT_ROUTES): string {
  const r = routes.find(x => x.from === fromCode && x.serviceCode === serviceCode);
  return r ? r.to : fromCode; // مسیر تعریف‌نشده: همان مرکز خودش
}

// ---------- تذکره غیابی ----------
/** خویشاوند درجه یک: فقط این نسبت‌ها پذیرفته می‌شوند. */
export const FIRST_DEGREE = ['پدر', 'مادر', 'برادر', 'خواهر', 'فرزند'] as const;
export type Relative = { relation: string; fullName: string; fatherName: string; tazkiraNo: string; province: string; district: string; docUploaded: boolean; inAfghanistan: boolean };
export type Check = { ok: true } | { ok: false; errors: string[] };

export function validateAbsenteeTazkira(relatives: unknown, hasPowerOfAttorney: boolean): Check {
  const errors: string[] = [];
  const list = Array.isArray(relatives) ? (relatives as Partial<Relative>[]) : [];
  const valid = list.filter(r => r && (FIRST_DEGREE as readonly string[]).includes(String(r.relation)));
  if (valid.length === 0) errors.push('حداقل یک خویشاوند درجه یک (پدر، مادر، برادر، خواهر یا فرزند) لازم است.');
  for (const [i, r] of valid.entries()) {
    const n = i + 1;
    if (r.inAfghanistan !== true) errors.push(`خویشاوند ${n}: باید در افغانستان ساکن باشد.`);
    for (const [k, label] of [['fullName', 'نام'], ['fatherName', 'نام پدر'], ['tazkiraNo', 'شمارهٔ تذکره'], ['province', 'ولایت'], ['district', 'ولسوالی']] as const)
      if (!String(r[k] ?? '').trim()) errors.push(`خویشاوند ${n}: ${label} الزامی است.`);
    if (r.docUploaded !== true) errors.push(`خویشاوند ${n}: سند هویتی او باید بارگذاری شود.`);
  }
  if (!hasPowerOfAttorney) errors.push('وکالت‌نامه برای تذکره غیابی الزامی است.');
  return errors.length ? { ok: false, errors } : { ok: true };
}

// ---------- سند رفت‌وبرگشت دانشجویی ----------
export type TravelDocInput = {
  applicantGender?: string; isStudent?: boolean; amayeshCard?: boolean; universityLetter?: boolean; studentCard?: boolean;
  hasPassport?: boolean; hasPowerOfAttorney?: boolean;
  mahram?: { fullName?: string; relation?: string; docUploaded?: boolean } | null;
  familyMembers?: { fullName?: string; relation?: string }[];
};
/** نسبت‌های محرم؛ فهرست دقیق را مرجع قانونی باید تأیید کند. */
export const MAHRAM_RELATIONS = ['پدر', 'برادر', 'همسر', 'پسر', 'عمو', 'دایی'] as const;

export function validateStudentTravelDoc(i: TravelDocInput): Check {
  const errors: string[] = [];
  if (i.isStudent !== true) errors.push('این سند فقط برای دانشجو صادر می‌شود.');
  if (!i.amayeshCard) errors.push('کارت آمایش (سند هویتی اصلی دانشجو) الزامی است.');
  if (!i.universityLetter) errors.push('نامهٔ دانشگاه الزامی است.');
  if (!i.studentCard) errors.push('کارت دانشجویی الزامی است.');
  if (!i.hasPassport && !i.hasPowerOfAttorney) errors.push('پاسپورت یا وکالت‌نامه لازم است.');
  if (i.applicantGender === 'FEMALE') {
    const m = i.mahram;
    if (!m || !String(m.fullName ?? '').trim()) errors.push('برای متقاضی زن، مشخصات محرم الزامی است.');
    else {
      if (!(MAHRAM_RELATIONS as readonly string[]).includes(String(m.relation))) errors.push('نسبت محرم معتبر نیست.');
      if (m.docUploaded !== true) errors.push('سند هویتی محرم باید بارگذاری شود.');
    }
  } else if (i.applicantGender !== 'MALE') errors.push('جنسیت متقاضی مشخص نیست.');
  for (const [k, f] of (i.familyMembers ?? []).entries())
    if (!String(f.fullName ?? '').trim() || !String(f.relation ?? '').trim()) errors.push(`عضو خانواده ${k + 1}: نام و نسبت الزامی است.`);
  return errors.length ? { ok: false, errors } : { ok: true };
}

// ---------- گیت خودکار ----------
export type GateDecision = { open: boolean; reason: string };
/** گیت فقط با نوبت معتبر همین مرکز، در بازهٔ زمانی نوبت، و تأیید بیومتریک (چهره + اثر انگشت) باز می‌شود. fail-closed. */
export function decideGate(a: { status?: string; consulateId?: string; startsAt?: Date; endsAt?: Date } | null, centerId: string, now: Date,
  bio: { faceVerified?: boolean; fingerprintVerified?: boolean }, graceMinutes = 15): GateDecision {
  if (!a) return { open: false, reason: 'NO_APPOINTMENT' };
  if (a.status !== 'BOOKED') return { open: false, reason: 'APPOINTMENT_NOT_ACTIVE' };
  if (a.consulateId !== centerId) return { open: false, reason: 'WRONG_CENTER' };
  if (!a.startsAt || !a.endsAt) return { open: false, reason: 'NO_TIME_WINDOW' };
  const from = a.startsAt.getTime() - graceMinutes * 60_000, to = a.endsAt.getTime() + graceMinutes * 60_000;
  if (now.getTime() < from || now.getTime() > to) return { open: false, reason: 'OUTSIDE_TIME_WINDOW' };
  if (bio.faceVerified !== true) return { open: false, reason: 'FACE_NOT_VERIFIED' };
  if (bio.fingerprintVerified !== true) return { open: false, reason: 'FINGERPRINT_NOT_VERIFIED' };
  return { open: true, reason: 'OK' };
}

// ---------- کارت آمایش، شاهد و تذکرهٔ کاغذی فامیل (تذکره غیابی، تثبیت هویت، تثبیت هویت ویژه) ----------
/** خدماتی که این سه شرط را دارند. */
export const WITNESS_SERVICES = ['TAZKIRA_ABSENTEE', 'IDENTITY_VERIFY', 'IDENTITY_VERIFY_SPECIAL'] as const;
export const needsWitnessRules = (serviceCode: string) => (WITNESS_SERVICES as readonly string[]).includes(serviceCode);
/** حداقل تعداد شاهد. فرض: یک شاهد؛ اگر دستورالعمل رسمی دو شاهد می‌خواهد فقط همین عدد را تغییر دهید. */
export const WITNESS_MIN_COUNT = 1;
export const WITNESS_ID_TYPES = ['تذکره', 'پاسپورت', 'کارت آمایش'] as const;

const toLatinDigits = (v: string) => v.replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0)).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660));
const normId = (v: string) => toLatinDigits(String(v ?? '')).replace(/[\s\-\/]/g, '').toUpperCase();
/** تذکرهٔ الکترونیکی = شمارهٔ ۱۳ رقمیِ خالص (طبق forms.ts)؛ هر شمارهٔ دیگر کاغذی فرض می‌شود. نوع را کاربر هم باید «کاغذی» اعلام کند. */
export const looksLikeEtazkira = (no: string) => /^[0-9]{13}$/.test(toLatinDigits(String(no ?? '')).replace(/[\s\-\/]/g, ''));

export type WitnessInput = { fullName?: string; fatherName?: string; idType?: string; idNo?: string };
export type WitnessRulesInput = {
  amayeshNo?: string;
  applicantIds?: string[];                       // شمارهٔ مدارک خود متقاضی (برای جلوگیری از شاهد بودن خودش)
  witnesses?: WitnessInput[];
  familyTazkira?: { fullName?: string; relation?: string; tazkiraNo?: string; tazkiraType?: string };
};
export function validateWitnessRules(i: WitnessRulesInput): Check {
  const errors: string[] = [];
  if (!String(i.amayeshNo ?? '').trim()) errors.push('شمارهٔ کارت آمایش متقاضی الزامی است.');
  const ws = Array.isArray(i.witnesses) ? i.witnesses : [];
  if (ws.length < WITNESS_MIN_COUNT) errors.push(`حداقل ${WITNESS_MIN_COUNT} شاهد لازم است.`);
  const own = new Set((i.applicantIds ?? []).map(normId).filter(Boolean));
  const seen = new Set<string>();
  for (const [k, w] of ws.entries()) {
    const n = k + 1;
    if (!String(w?.fullName ?? '').trim()) errors.push(`شاهد ${n}: نام الزامی است.`);
    if (!String(w?.fatherName ?? '').trim()) errors.push(`شاهد ${n}: نام پدر الزامی است.`);
    if (!(WITNESS_ID_TYPES as readonly string[]).includes(String(w?.idType ?? ''))) errors.push(`شاهد ${n}: نوع مدرک باید تذکره، پاسپورت یا کارت آمایش باشد.`);
    const id = normId(String(w?.idNo ?? ''));
    if (!id) errors.push(`شاهد ${n}: شمارهٔ مدرک الزامی است.`);
    else {
      if (own.has(id)) errors.push(`شاهد ${n}: شاهد نمی‌تواند خود متقاضی باشد.`);
      if (seen.has(id)) errors.push(`شاهد ${n}: مدرک شاهد تکراری است.`);
      seen.add(id);
    }
  }
  const f = i.familyTazkira;
  if (!f || !String(f.tazkiraNo ?? '').trim()) errors.push('شمارهٔ تذکرهٔ کاغذی یکی از اعضای فامیل الزامی است.');
  else {
    if (String(f.tazkiraType ?? '') !== 'کاغذی') errors.push('تذکرهٔ عضو فامیل باید «کاغذی» باشد.');
    if (looksLikeEtazkira(String(f.tazkiraNo))) errors.push('شمارهٔ ۱۳ رقمی مربوط به تذکرهٔ الکترونیکی است؛ تذکرهٔ کاغذی لازم است.');
  }
  return errors.length ? { ok: false, errors } : { ok: true };
}
const mergeChecks = (...cs: Check[]): Check => {
  const errors = cs.flatMap(c => (c.ok ? [] : c.errors));
  return errors.length ? { ok: false, errors } : { ok: true };
};

// ---------- اتصال به فرم ثبت درخواست ----------
/**
 * قوانین قابل‌بررسی از روی دادهٔ فرم، در لحظهٔ ثبت درخواست. فایل‌ها (سند خویشاوند، نامهٔ دانشگاه، کارت دانشجویی، سند محرم) بعد از ثبت بارگذاری می‌شوند؛
 * بررسی وجود آن‌ها در این تابع «به تعویق افتاده» است و باید در مرحلهٔ بازبینی مدارک اجرا شود (docUploaded در اینجا عمداً true فرض می‌شود، نه تأیید).
 */
export function checkServiceRules(serviceCode: string, f: Record<string, unknown>): Check {
  const s = (k: string) => String(f[k] ?? '').trim();
  const witnessCheck = (): Check => needsWitnessRules(serviceCode) ? validateWitnessRules({
    amayeshNo: s('amayeshNo'),
    applicantIds: [s('docNo'), s('amayeshNo'), s('nationalId'), s('tazkiraNo'), s('passportNo')],
    witnesses: [{ fullName: s('witnessName'), fatherName: s('witnessFather'), idType: s('witnessIdType'), idNo: s('witnessIdNo') }],
    familyTazkira: serviceCode === 'TAZKIRA_ABSENTEE'
      ? { fullName: s('relName'), relation: s('relRelation'), tazkiraNo: s('relTazkira'), tazkiraType: s('relTazkiraType') }
      : { fullName: s('famName'), relation: s('famRelation'), tazkiraNo: s('famTazkira'), tazkiraType: s('famTazkiraType') },
  }) : { ok: true };
  if (serviceCode === 'TAZKIRA_ABSENTEE') {
    return mergeChecks(validateAbsenteeTazkira([{ relation: s('relRelation'), fullName: s('relName'), fatherName: s('relFather'), tazkiraNo: s('relTazkira'),
      province: s('relProvince'), district: s('relDistrict'), inAfghanistan: s('relInAfg') === 'بله', docUploaded: true }], s('poaRef').length > 0), witnessCheck());
  }
  if (serviceCode === 'IDENTITY_VERIFY' || serviceCode === 'IDENTITY_VERIFY_SPECIAL') return witnessCheck();
  if (serviceCode === 'STUDENT_TRAVEL_DOC') {
    const gender = s('gender') === 'زن' ? 'FEMALE' : s('gender') === 'مرد' ? 'MALE' : '';
    const fam = s('familyTravel').split('\n').map(x => x.trim()).filter(Boolean).map(l => { const [fullName = '', relation = ''] = l.split(/[|،,-]/).map(x => x.trim()); return { fullName, relation }; });
    return validateStudentTravelDoc({ applicantGender: gender, isStudent: true, amayeshCard: true, universityLetter: true, studentCard: true, hasPassport: s('idDoc') === 'پاسپورت', hasPowerOfAttorney: s('idDoc') === 'وکالت‌نامه',
      mahram: gender === 'FEMALE' ? { fullName: s('mahramName'), relation: s('mahramRelation'), docUploaded: true } : null, familyMembers: fam });
  }
  return { ok: true };
}

// ---------- فهرست اقلام روز مراجعه (روی برگهٔ نوبت چاپ می‌شود) ----------
const COMMON_VISIT=['اصل مدرک هویتی', 'برگهٔ نوبت (چاپی یا روی گوشی)', 'حضور شخص متقاضی برای تشخیص چهره و اثر انگشت'];
const VISIT_ITEMS:Record<string,string[]>={
 PASSPORT:['پاسپورت قبلی (در صورت تمدید)','دو قطعه عکس ۳×۴ تازه'],
 IDENTITY_VERIFY:['کارت آمایش (اصل)','تذکرهٔ کاغذی (اصل) یکی از اعضای فامیل','حضور شاهد با اصل مدرک هویتی','مدرک موجود (تذکره، پاسپورت) در صورت وجود'],
 IDENTITY_VERIFY_SPECIAL:['کارت آمایش (اصل)','تذکرهٔ کاغذی (اصل) یکی از اعضای فامیل','حضور شاهد با اصل مدرک هویتی','مدارک پشتیبان دلیل درخواست ویژه','مدرک موجود در صورت وجود'],
 TAZKIRA_ABSENTEE:['کارت آمایش (اصل)','وکالت‌نامه','تذکرهٔ کاغذی (اصل یا تصویر) خویشاوند درجه یک در افغانستان','حضور شاهد با اصل مدرک هویتی'],
 POWER_OF_ATTORNEY:['مدرک هویتی موکل','مشخصات وکیل'],
 STUDENT_TRAVEL_DOC:['کارت آمایش (اصل)','نامهٔ دانشگاه','کارت دانشجویی','پاسپورت یا وکالت‌نامه','برای بانوان: حضور محرم با مدرک هویتی'],
};
export const visitChecklist=(serviceCode:string):string[]=>[...COMMON_VISIT,...(VISIT_ITEMS[serviceCode]??[])];


// ---------- چک‌لیست مدارک دانشجویی (مرحلهٔ بازبینی مدارک) ----------
/** قرارداد نوع مدارک دانشجویی. نگاشت این نام‌ها به documentType واقعی پایگاه داده هنوز تأیید نشده است. */
export const STUDENT_DOC_TYPES = ['AMAYESH', 'UNIVERSITY_LETTER', 'STUDENT_CARD'] as const;
const STUDENT_DOC_FA: Record<(typeof STUDENT_DOC_TYPES)[number], string> = {
  AMAYESH: 'کارت آمایش', UNIVERSITY_LETTER: 'نامهٔ وضعیت تحصیلی دانشگاه', STUDENT_CARD: 'کارت دانشجویی',
};
/**
 * هر سه مدرک باید (غیرردشده) موجود باشد و کارت آمایش فقط یک‌بار بارگذاری شود. متقاضی غیردانشجو هرگز ملزم به مدارک دانشجویی نیست.
 * بارگذاری مدرک، اصالت آن را ثابت نمی‌کند؛ تأیید اصالت با بازبین است.
 */
export function checkStudentDocSet(isStudent: boolean, docs: { documentType: string; reviewStatus: string }[]): Check {
  if (!isStudent) return { ok: true };
  const live = docs.filter(d => d.reviewStatus !== 'REJECTED' && d.reviewStatus !== 'NEEDS_CORRECTION');
  const errors: string[] = [];
  for (const t of STUDENT_DOC_TYPES) if (!live.some(d => d.documentType === t)) errors.push(`${STUDENT_DOC_FA[t]} الزامی است.`);
  if (live.filter(d => d.documentType === 'AMAYESH').length > 1) errors.push('کارت آمایش فقط یک‌بار باید بارگذاری شود.');
  return errors.length ? { ok: false, errors } : { ok: true };
}
