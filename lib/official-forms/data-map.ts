// Stage 48 — نگاشت اطلاعات متقاضی/درخواست به کلیدهای فرم رسمی؛ اطلاعات فقط یک‌بار گرفته می‌شود و اینجا فقط «نگاشت» است (چیزی ساخته/حدس زده نمی‌شود).
import type { FormData } from './overlay-core';
export type MapInput = {
  applicantName: string; phone?: string | null; nationalId?: string | null; trackingCode?: string; createdAt?: Date; missionName?: string | null;
  profile?: { fatherName?: string | null; nationality?: string | null; residenceCountry?: string | null; residenceCity?: string | null; address?: string | null; postalCode?: string | null; dateOfBirth?: Date | null; gender?: string | null; passportNumber?: string | null; identityDocumentType?: string | null } | null;
  email?: string | null;
  values: Record<string, string>;      // formData همان درخواست (فیلدهای اختصاصی خدمت)
  signatureDataUri?: string | null; photoDataUri?: string | null; signedAt?: Date | null;
};
const iso = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : undefined);
const GENDER: Record<string, string> = { male: 'male', female: 'female', MALE: 'male', FEMALE: 'female', مرد: 'male', زن: 'female', M: 'male', F: 'female' };
/** مقدار صریح فرم اختصاصی بر پروفایل مقدم است؛ پروفایل فقط جای خالی را پر می‌کند. مقدار خالی ⇒ فیلد در فرم خالی می‌ماند. */
export function mapApplicantToForm(i: MapInput): FormData {
  const p = i.profile ?? {};
  const base: FormData = {
    fileNo: i.trackingCode, date: iso(i.createdAt), mission: i.missionName ?? undefined,
    applicantName: i.applicantName, fatherName: p.fatherName ?? undefined, applicantFather: p.fatherName ?? undefined,
    nationality: p.nationality ?? undefined, residenceCountry: p.residenceCountry ?? undefined, residenceCity: p.residenceCity ?? undefined,
    address: p.address ?? undefined, applicantAddress: p.address ?? undefined, postalCode: p.postalCode ?? undefined, applicantPhone: i.phone ?? undefined,
    dob: iso(p.dateOfBirth), gender: p.gender ? GENDER[p.gender] : undefined, passportNo: p.passportNumber ?? undefined,
    tazkiraNo: p.identityDocumentType && /تذکره|TAZKIRA/i.test(p.identityDocumentType) ? (i.nationalId ?? undefined) : undefined,
    phone: i.phone ?? undefined, email: i.email ?? undefined,
    fullName: i.applicantName, idNo: (i.nationalId ?? p.passportNumber) ?? undefined,
    declName: i.applicantName, declDate: iso(i.signedAt),
    signature: i.signatureDataUri ?? undefined, photo: i.photoDataUri ?? undefined,
  };
  const out: FormData = {};
  for (const [k, v] of Object.entries(base)) if (v !== undefined && v !== '') out[k] = v;
  for (const [k, v] of Object.entries(i.values)) if (!k.startsWith('__') && typeof v === 'string' && v.trim() && k !== 'signature' && k !== 'photo') out[k] = v;
  if (i.signatureDataUri) out.signature = i.signatureDataUri; else delete out.signature;   // امضا فقط از رکورد تأییدشده می‌آید، نه از فیلد آزاد
  if (i.photoDataUri) out.photo = i.photoDataUri; else delete out.photo;
  return out;
}
