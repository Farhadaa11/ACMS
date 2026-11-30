// Stage 48 — ثبت فرم رسمی هر خدمت. فقط فرم‌هایی که «نقشهٔ فیلد» واقعی دارند mapped=true هستند؛ بقیه عمداً رد می‌شوند (فرم ناقص/حدسی تولید نمی‌شود).
import type { FormSpec } from './overlay-core';
import { PASSPORT_FORM, PASSPORT_LANG_PAGES } from './passport';
import { INHERITANCE_FORM, INHERITANCE_PAGES } from './inheritance';
import { TAZKIRA_FORM, POWER_OF_ATTORNEY_FORM, ATTESTATION_FORM, MARRIAGE_FORM, CELIBACY_FORM, BIRTH_FORM, CONFESSION_FORM, IDENTITY_VERIFY_FORM, CHARACTER_CERT_FORM, NO_PASSPORT_FORM, TAZKIRA_TRANSLATION_FORM, DECEASED_TRANSFER_FORM, ENTRY_PERMIT_FORM } from './forms-generated';
import { CM_TO_PT, PHOTO_CM } from './photo-core';
import { genericFormDef } from './generic';
import { SERVICE_SCHEMAS } from '../forms';

const LANG_PAGES = { dari: [0, 1], pashto: [2, 3], english: [4, 5] } as const;
export type FormLang = 'dari' | 'english' | 'pashto';
export type OfficialFormDef = {
  formCode: string; spec: FormSpec; langPages: Record<FormLang, readonly number[]>; generic?: boolean;
  photo: 'REQUIRED' | 'OPTIONAL' | 'NONE';       // بر پایهٔ وجود کادر عکس در فرم رسمی
  signature: 'REQUIRED';                          // همهٔ فرم‌های رسمی دارای بخش اقرار/امضا هستند
};
/** کد خدمت (Service.code) → فرم رسمی نقشه‌دار. */
export const OFFICIAL_FORMS: Record<string, OfficialFormDef> = {
  PASSPORT: { formCode: 'passport', spec: PASSPORT_FORM, langPages: PASSPORT_LANG_PAGES as any, photo: 'REQUIRED', signature: 'REQUIRED' },
  TAZKIRA: { formCode: TAZKIRA_FORM.code, spec: TAZKIRA_FORM, langPages: LANG_PAGES as any, photo: 'REQUIRED', signature: 'REQUIRED' },
  POWER_OF_ATTORNEY: { formCode: POWER_OF_ATTORNEY_FORM.code, spec: POWER_OF_ATTORNEY_FORM, langPages: LANG_PAGES as any, photo: 'NONE', signature: 'REQUIRED' },
  ATTESTATION: { formCode: ATTESTATION_FORM.code, spec: ATTESTATION_FORM, langPages: LANG_PAGES as any, photo: 'NONE', signature: 'REQUIRED' },
  MARRIAGE: { formCode: MARRIAGE_FORM.code, spec: MARRIAGE_FORM, langPages: LANG_PAGES as any, photo: 'NONE', signature: 'REQUIRED' },
  CELIBACY: { formCode: CELIBACY_FORM.code, spec: CELIBACY_FORM, langPages: LANG_PAGES as any, photo: 'REQUIRED', signature: 'REQUIRED' },
  BIRTH: { formCode: BIRTH_FORM.code, spec: BIRTH_FORM, langPages: LANG_PAGES as any, photo: 'NONE', signature: 'REQUIRED' },
  CONFESSION: { formCode: CONFESSION_FORM.code, spec: CONFESSION_FORM, langPages: LANG_PAGES as any, photo: 'NONE', signature: 'REQUIRED' },
  IDENTITY_VERIFY: { formCode: IDENTITY_VERIFY_FORM.code, spec: IDENTITY_VERIFY_FORM, langPages: LANG_PAGES as any, photo: 'REQUIRED', signature: 'REQUIRED' },
  CHARACTER_CERT: { formCode: CHARACTER_CERT_FORM.code, spec: CHARACTER_CERT_FORM, langPages: LANG_PAGES as any, photo: 'REQUIRED', signature: 'REQUIRED' },
  NO_PASSPORT: { formCode: NO_PASSPORT_FORM.code, spec: NO_PASSPORT_FORM, langPages: LANG_PAGES as any, photo: 'NONE', signature: 'REQUIRED' },
  TAZKIRA_TRANSLATION: { formCode: TAZKIRA_TRANSLATION_FORM.code, spec: TAZKIRA_TRANSLATION_FORM, langPages: LANG_PAGES as any, photo: 'NONE', signature: 'REQUIRED' },
  DECEASED_TRANSFER: { formCode: DECEASED_TRANSFER_FORM.code, spec: DECEASED_TRANSFER_FORM, langPages: LANG_PAGES as any, photo: 'NONE', signature: 'REQUIRED' },
  ENTRY_PERMIT: { formCode: ENTRY_PERMIT_FORM.code, spec: ENTRY_PERMIT_FORM, langPages: LANG_PAGES as any, photo: 'REQUIRED', signature: 'REQUIRED' },
  INHERITANCE: { formCode: 'inheritance_certificate', spec: INHERITANCE_FORM, langPages: INHERITANCE_PAGES as any, photo: 'NONE', signature: 'REQUIRED' },
};
/** فرم‌هایی که PDF رسمی و تصویر صفحه دارند ولی هنوز نقشهٔ مختصات ندارند (خدمت ← پوشهٔ تصویر)؛ صرفاً برای گزارش وضعیت، نه تولید. */
export const UNMAPPED_FORM_DIRS: Record<string, string> = {};   // Stage 49: هر ۱۵ فرم رسمی نقشهٔ میدانی دارند
export const officialFormFor = (serviceCode: string): OfficialFormDef | null => OFFICIAL_FORMS[serviceCode] ?? null;
const GENERIC_CACHE = new Map<string, OfficialFormDef>();
/** فرم آنلاین هر خدمت: فرم رسمی نقشه‌دار اگر هست، وگرنه فرم عمومی ACMS (برای همهٔ خدمات فعال). */
export function formDefFor(serviceCode: string): OfficialFormDef {
  const official = officialFormFor(serviceCode); if (official) return official;
  let d = GENERIC_CACHE.get(serviceCode);
  if (!d) { d = genericFormDef(serviceCode, (SERVICE_SCHEMAS[serviceCode] ?? []).map(f => ({ key: f.key, label: f.label, type: f.type }))) as unknown as OfficialFormDef; GENERIC_CACHE.set(serviceCode, d); }
  return d;
}

/** کادر عکس هر فرم از خود نقشه خوانده می‌شود؛ باید با نسبت ۴×۵ سازگار باشد. */
export function photoBoxes(def: OfficialFormDef) {
  const out: { page: number; w: number; h: number; ratio: number }[] = [];
  def.spec.pages.forEach((pg, page) => pg.fields.forEach(f => { if (f.kind === 'image' && f.key === 'photo') out.push({ page, w: f.w, h: f.h, ratio: f.w / f.h }); }));
  return out;
}
export const PHOTO_BOX_PT = { w: PHOTO_CM.w * CM_TO_PT, h: PHOTO_CM.h * CM_TO_PT };
