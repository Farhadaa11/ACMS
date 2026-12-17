// هستهٔ خالص «مدارک اختصاصی هر خدمت». هر خدمت فهرست مدارک خودش را دارد؛ هر خانه (slot) یک category در مدل Document است.
// نکته: فهرست‌ها پیش‌فرض اولیه‌اند (بر پایهٔ فرم پاسپورت و فیلدهای فعلی خدمات) و باید با دستورالعمل رسمی سفارت تطبیق و در صورت نیاز ویرایش شوند؛ هیچ الزام رسمی حدس زده نشده است.
export type Audience = 'FINANCE' | 'STAFF';
export type Slot = {
  category: string; label: string; required: boolean;
  /** فقط وقتی فیلد دیگر فرم یکی از مقادیر باشد، این مدرک لازم است (مثلاً پاسپورت قبلی فقط برای «تمدید»). */
  requiredWhen?: { key: string; in: string[] };
  /** چه کسی تأیید می‌کند: امور مالی (رسید) یا کارمند بخش (بقیه). */
  reviewer: Audience; hint?: string;
};
export const DOC_CATEGORIES = ['PASSPORT','TAZKIRA','PHOTO','DOCUMENT','OTHER','AMAYESH','UNIVERSITY_LETTER','STUDENT_CARD',
  'SIGNED_FORM','PAYMENT_RECEIPT','PREV_PASSPORT','BIRTH_CERT','MARRIAGE_CERT','RESIDENCE_DOC','POA_DOC','ATTESTED_ORIGINAL','RELATIVE_ID','WITNESS_ID'] as const;
export const DOC_LABEL_FA: Record<string, string> = {
  PASSPORT:'تصویر پاسپورت',TAZKIRA:'تذکره',PHOTO:'عکس ۴×۵ (پس‌زمینه سفید)',DOCUMENT:'سند / مدرک',OTHER:'سایر',AMAYESH:'کارت آمایش',
  UNIVERSITY_LETTER:'نامهٔ وضعیت تحصیلی دانشگاه',STUDENT_CARD:'کارت دانشجویی',SIGNED_FORM:'فرم درخواست امضاشده',PAYMENT_RECEIPT:'رسید/فیش پرداخت',
  PREV_PASSPORT:'پاسپورت قبلی',BIRTH_CERT:'سند تولد',MARRIAGE_CERT:'سند ازدواج',RESIDENCE_DOC:'مدرک اقامت در ایران',POA_DOC:'وکالت‌نامه',
  ATTESTED_ORIGINAL:'سند اصلی برای تصدیق',RELATIVE_ID:'تذکرهٔ خویشاوند',WITNESS_ID:'مدرک هویتی شاهد',FACE_CAPTURE:'عکس تأیید هویت (چهرهٔ زنده)'};
const S = (category: string, required = true, extra: Partial<Slot> = {}): Slot => ({ category, label: DOC_LABEL_FA[category] || category, required, reviewer: 'STAFF', ...extra });
const COMMON: Slot[] = [S('SIGNED_FORM'), S('PHOTO'), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })];
const ID_ONE: Slot = S('TAZKIRA', true, { hint: 'تذکره یا پاسپورت؛ کپی/عکس واضح' });
/** تذکرهٔ کاغذی یکی از اعضای فامیل (الزامی برای تذکره غیابی، تثبیت هویت و تثبیت هویت ویژه). همان دستهٔ RELATIVE_ID تا پرونده‌های قبلی یتیم نشوند. */
const PAPER_REL: Slot = S('RELATIVE_ID', true, { label: 'تذکرهٔ کاغذی خویشاوند', hint: 'فقط تذکرهٔ کاغذی (غیرالکترونیکی) یکی از اعضای فامیل؛ تصویر واضح هر دو روی' });
/** شاهد: مدرک هویتی شاهد بارگذاری شود؛ شاهد باید در روز نوبت حضور داشته باشد. */
const WITNESS: Slot = S('WITNESS_ID', true, { hint: 'تذکره، پاسپورت یا کارت آمایش شاهد؛ شاهد نباید خود متقاضی باشد' });
export const SERVICE_DOC_SLOTS: Record<string, Slot[]> = {
  // Passport: Tehran embassy notices specify valid identity/tazkira routes, Iranian residence documents,
  // birth certificate/parental ID for eligible minors, and police notice for lost/damaged passport.
  PASSPORT: [S('SIGNED_FORM'), S('PHOTO'), S('TAZKIRA'), S('RESIDENCE_DOC'),
    S('PREV_PASSPORT', false, { requiredWhen: { key: 'type', in: ['تمدید', 'مفقودی/سرقتی'] } }),
    S('BIRTH_CERT', false, { requiredWhen: { key: 'ageGroup', in: ['زیر ۱۰ سال'] } }),
    S('RELATIVE_ID', false, { requiredWhen: { key: 'ageGroup', in: ['زیر ۱۰ سال'] } }),
    S('DOCUMENT', false, { requiredWhen: { key: 'type', in: ['مفقودی/سرقتی'] }, hint: 'برای پاسپورت مفقود/مخدوش: نامه پولیس اداره گذرنامه ایران' }),
    S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  TAZKIRA: [S('SIGNED_FORM'), S('PHOTO'), S('TAZKIRA', false, { requiredWhen: { key: 'type', in: ['المثنی (مفقودی)', 'اصلاح مشخصات'] } }), S('RELATIVE_ID', false), S('BIRTH_CERT', false), S('DOCUMENT', false, { hint: 'مدارک حمایوی؛ مورد نیاز بر اساس مسیر پرونده' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  TAZKIRA_ABSENTEE: [S('SIGNED_FORM'), S('AMAYESH'), PAPER_REL, S('POA_DOC'), WITNESS, S('DOCUMENT', false, { hint: 'مدارک هویتی/قرابت خویشاوند در افغانستان' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  ATTESTATION: [S('SIGNED_FORM'), S('ATTESTED_ORIGINAL'), ID_ONE, S('DOCUMENT', false, { hint: 'مدرک تاییدات قبلی/ترجمه، در صورت مرتبط بودن' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  POWER_OF_ATTORNEY: [S('SIGNED_FORM'), ID_ONE, S('DOCUMENT', true, { hint: 'مشخصات و موضوع وکالت و اسناد پشتیبان مربوط به موضوع' }), S('PHOTO', false), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  BIRTH: [S('SIGNED_FORM'), S('BIRTH_CERT'), ID_ONE, S('RELATIVE_ID', true, { hint: 'مدارک هویتی هر دو والد؛ مطابق اطلاعات ثبت‌شده در فرم' }), S('DOCUMENT', false, { hint: 'مدارک والدین و اسناد تکمیلی مرتبط' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  MARRIAGE: [S('SIGNED_FORM'), ID_ONE, S('RELATIVE_ID', true, { hint: 'مدرک هویتی اقارب اصولی خانم (طبق اطلاعیه تهران؛ در شرایط استثنا سند جایگزین)' }), S('DOCUMENT', true, { hint: 'مدرک هویتی طرف دوم و دو شاهد؛ در صورت وجود طفل، اسناد رسمی اولاد/گواهی ولادت' }), S('PHOTO', true, { hint: 'عکس ۴×۳ برای هر متقاضی' }), S('MARRIAGE_CERT', false), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  VISA: [S('SIGNED_FORM'), S('PHOTO'), S('PASSPORT'), S('RESIDENCE_DOC', false), S('DOCUMENT', false, { hint: 'مدارک پشتیبان متناسب با نوع ویزا؛ فهرست نهایی نیازمند تایید' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  STUDENT: [S('SIGNED_FORM'), ID_ONE, S('STUDENT_CARD', false), S('UNIVERSITY_LETTER', false), S('DOCUMENT', false, { hint: 'مدارک تحصیلی/اقامتی؛ الزامات خدمت باید تایید شود' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  STUDENT_TRAVEL_DOC: [S('SIGNED_FORM'), S('PHOTO'), S('AMAYESH'), S('UNIVERSITY_LETTER'), S('STUDENT_CARD'), S('PASSPORT', false, { requiredWhen: { key: 'idDoc', in: ['پاسپورت'] } }), S('POA_DOC', false, { requiredWhen: { key: 'idDoc', in: ['وکالت‌نامه'] } }), S('DOCUMENT', false, { hint: 'اسناد تکمیلی مرتبط با درخواست سفر دانشجویی؛ تایید نهایی لازم است' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  IDENTITY_VERIFY: [S('SIGNED_FORM'), S('AMAYESH'), S('TAZKIRA', false, { requiredWhen: { key: 'docType', in: ['تذکره'] } }), S('PASSPORT', false, { requiredWhen: { key: 'docType', in: ['پاسپورت'] } }), PAPER_REL, WITNESS, S('PHOTO', true, { hint: 'سه قطعه عکس ۳×۴؛ اطلاعیه تهران' }), S('DOCUMENT', false, { hint: 'برای متولد ایران بدون تذکره: گواهی ولادت، اسناد تحصیلی/محلی، نکاح‌نامه و پاسپورت خانوار' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  IDENTITY_VERIFY_SPECIAL: [S('SIGNED_FORM'), S('AMAYESH'), S('TAZKIRA', false, { requiredWhen: { key: 'docType', in: ['تذکره'] } }), S('PASSPORT', false, { requiredWhen: { key: 'docType', in: ['پاسپورت'] } }), PAPER_REL, WITNESS, S('PHOTO', true, { hint: 'سه قطعه عکس ۳×۴؛ اطلاعیه تهران' }), S('DOCUMENT', true, { hint: 'شرح و مدارک پشتیبان وضعیت ویژه؛ فهرست موردی' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  BANK_ACCOUNT: [S('SIGNED_FORM'), ID_ONE, S('RESIDENCE_DOC'), S('DOCUMENT', false), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  MONEY_TRANSFER: [S('SIGNED_FORM'), ID_ONE, S('RESIDENCE_DOC'), S('DOCUMENT', false), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  INHERITANCE: [S('SIGNED_FORM'), ID_ONE, S('DOCUMENT', true, { hint: 'اسناد فوت، قرابت و اسناد وراث؛ فهرست دقیق باید از مرجع تایید شود' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  DECEASED_TRANSFER: [S('SIGNED_FORM'), ID_ONE, S('DOCUMENT', true, { hint: 'گواهی فوت و اسناد مربوط به انتقال؛ الزامات نهایی نیازمند تایید' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  CELIBACY: [S('SIGNED_FORM'), ID_ONE, S('PHOTO'), S('RESIDENCE_DOC', false), S('DOCUMENT', false, { hint: 'مدارک تایید keadaan شخصی، در صورت وجود' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  CONFESSION: [S('SIGNED_FORM'), ID_ONE, WITNESS, S('DOCUMENT', true, { hint: 'مدارک مربوط به موضوع اقرار' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  CHARACTER_CERT: [S('SIGNED_FORM'), ID_ONE, S('PHOTO'), S('RESIDENCE_DOC', false), S('DOCUMENT', false, { hint: 'مرجع صدور مدارک قبلی' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  NO_PASSPORT: [S('SIGNED_FORM'), ID_ONE, S('DOCUMENT', false, { hint: 'رسید بانکی/مرجع بانکی درخواست' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  TAZKIRA_TRANSLATION: [S('SIGNED_FORM'), ID_ONE, S('DOCUMENT', true, { hint: 'نسخه اصلی تذکره یا مدرک مبدا برای ترجمه' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  ENTRY_PERMIT: [S('SIGNED_FORM'), S('PHOTO'), S('PASSPORT'), S('RESIDENCE_DOC'), S('DOCUMENT', false, { hint: 'تأشیره/اقامه مقصد و اسناد مربوط به ورود' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
  OTHER: [S('SIGNED_FORM'), S('DOCUMENT', false, { hint: 'مدارک اختصاصی را کارمند خدمت تعریف/تکمیل کند' }), S('PAYMENT_RECEIPT', true, { reviewer: 'FINANCE' })],
};
/** خدمت ناشناخته ← fail-closed: حداقل فرم امضاشده و رسید پرداخت. */
export function slotsFor(serviceCode: string, formData: Record<string, unknown> = {}): Slot[] {
  const base = SERVICE_DOC_SLOTS[serviceCode] ?? SERVICE_DOC_SLOTS.OTHER;
  return base.map(s => ({ ...s, required: s.required || (!!s.requiredWhen && s.requiredWhen.in.includes(String(formData[s.requiredWhen.key] ?? ''))) }));
}
export type SlotState = 'MISSING' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'NEEDS_CORRECTION';
export type DocRow = { id?: string; category: string; status: string; version: number; originalName?: string; reviewNote?: string | null };
export type ChecklistItem = Slot & { state: SlotState; documentId?: string; version?: number; reviewNote?: string | null };
/** برای هر خانه فقط «آخرین نسخه» ملاک است؛ بارگذاری مجدد جای نسخهٔ ردشده را می‌گیرد. */
export function checklist(serviceCode: string, formData: Record<string, unknown>, docs: DocRow[]): ChecklistItem[] {
  const latest = new Map<string, DocRow>();
  for (const d of docs) { const p = latest.get(d.category); if (!p || d.version > p.version) latest.set(d.category, d); }
  return slotsFor(serviceCode, formData).map(s => {
    const d = latest.get(s.category);
    const st = d && ['PENDING', 'APPROVED', 'REJECTED', 'NEEDS_CORRECTION'].includes(d.status) ? (d.status as SlotState) : d ? 'PENDING' : 'MISSING';
    return { ...s, state: st, documentId: d?.id, version: d?.version, reviewNote: d?.reviewNote };
  });
}
/** آمادگی برای مرحلهٔ بعد: همهٔ خانه‌های الزامیِ همان بررسی‌کننده باید APPROVED باشند. */
export function readiness(items: ChecklistItem[], who: Audience): { ok: boolean; missing: string[]; pending: string[]; blocked: string[] } {
  const mine = items.filter(i => i.required && i.reviewer === who);
  return {
    ok: mine.every(i => i.state === 'APPROVED'),
    missing: mine.filter(i => i.state === 'MISSING').map(i => i.category),
    pending: mine.filter(i => i.state === 'PENDING').map(i => i.category),
    blocked: mine.filter(i => i.state === 'REJECTED' || i.state === 'NEEDS_CORRECTION').map(i => i.category),
  };
}
/** شهروند فقط برای ثبت/ارسال باید همهٔ مدارک الزامی را بارگذاری کرده باشد (رسید فقط بعد از صدور فاکتور). */
export function readyToSubmit(items: ChecklistItem[], opts: { invoiceIssued: boolean }): { ok: boolean; missing: string[] } {
  const missing = items.filter(i => i.required && (i.category !== 'PAYMENT_RECEIPT' || opts.invoiceIssued) && (i.state === 'MISSING' || i.state === 'REJECTED' || i.state === 'NEEDS_CORRECTION')).map(i => i.category);
  return { ok: missing.length === 0, missing };
}

/** امور مالی فقط فرم درخواست، عکس و رسید پرداخت را می‌بیند؛ مدارک هویتی/خانوادگی برای مالی دیده نمی‌شود (حداقل دسترسی لازم). */
/** دسته‌هایی که فقط سامانه می‌سازد (کاربر نمی‌تواند بارگذاری کند): عکس زندهٔ تأیید هویت. */
export const SYSTEM_DOC_CATEGORIES = ['FACE_CAPTURE'] as const;
export const FINANCE_VISIBLE_CATEGORIES: readonly string[] = ['PAYMENT_RECEIPT']; // D-02 (owner-approved): FINANCE sees only payment receipts (plus invoice/payment data via finance APIs); no identity documents, photos, signed forms, or biometric evidence.
export const categoryVisibleTo = (role: string, category: string) => role !== 'FINANCE' || FINANCE_VISIBLE_CATEGORIES.includes(category);

/** مدارک الزامیِ غیررسیدی که شهروند هنوز باید بارگذاری/اصلاح کند. قفل پرداخت و ارسال به بخش از همین استفاده می‌کند. */
export const citizenMissing = (items: ChecklistItem[]) =>
  items.filter(i => i.required && i.category !== 'PAYMENT_RECEIPT' && (i.state === 'MISSING' || i.state === 'REJECTED' || i.state === 'NEEDS_CORRECTION'));

/** خدماتی که فرم رسمی آنلاین (نقشه‌دار در lib/official-forms/registry.ts) دارند: «فرم درخواست امضاشده» برای آن‌ها آپلود نمی‌شود؛
 *  فرم با اطلاعات شهروند خودکار پر و در صفحهٔ مدارک امضا/تولید می‌شود و همان خانهٔ SIGNED_FORM را پر می‌کند. */
export const ONLINE_FORM_SERVICE_CODES: readonly string[] = ['PASSPORT','TAZKIRA','POWER_OF_ATTORNEY','ATTESTATION','MARRIAGE','CELIBACY','BIRTH','CONFESSION','IDENTITY_VERIFY','CHARACTER_CERT','NO_PASSPORT','TAZKIRA_TRANSLATION','DECEASED_TRANSFER','ENTRY_PERMIT','INHERITANCE'];
/** از این پس فرم آنلاین برای همهٔ خدمات فعال است: فرم رسمی نقشه‌دار برای ONLINE_FORM_SERVICE_CODES و فرم عمومی ACMS برای بقیه (lib/official-forms/generic.ts). */
export const hasOnlineForm = (_serviceCode: string) => true;
