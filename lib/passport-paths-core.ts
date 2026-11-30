/** Four independent passport application paths. Pure validation rules are shared by API/UI/tests. */
export const PASSPORT_PATHS = [
  'OLD_FAMILY_HANDWRITTEN',
  'SPECIAL_IDENTITY_VERIFICATION',
  'FAMILY_TO_EPASSPORT_CONVERSION',
  'STANDARD_VALID_TAZKIRA',
] as const;
export type PassportPath = (typeof PASSPORT_PATHS)[number];
export type PassportField = { key: string; label: string; required: boolean; type?: 'text'|'date'|'number'|'file'|'select'; options?: string[] };
export type PassportDocumentRule = { category: string; label: string; required: boolean; perMember?: boolean; note?: string };
export type PassportValidation = { ok: boolean; errors: Record<string,string>; missingDocuments: string[]; requiresSpecialistReview: boolean };

export const PATH_META: Record<PassportPath, { code:string; title:string; description:string; requiresSpecialistReview:boolean; family:boolean; fields:PassportField[]; documents:PassportDocumentRule[] }> = {
 OLD_FAMILY_HANDWRITTEN: { code:'P01', title:'پاسپورت خانواری قدیمی دست‌نویس', description:'برای دارنده پاسپورت خانواری قدیمی؛ ثبت اولیه بدون تذکره شخصی.', requiresSpecialistReview:false, family:true,
  fields:[{key:'familyHeadName',label:'نام سرپرست خانواده',required:true},{key:'oldFamilyPassportNo',label:'شماره پاسپورت خانواری (در صورت وجود)',required:false},{key:'familyMembersJson',label:'اعضای خانواده (JSON)',required:true}],
  documents:[{category:'PREV_PASSPORT',label:'تصویر پاسپورت خانواری قدیمی',required:true},{category:'RESIDENCE_DOC',label:'مدرک اقامت اعضا',required:true,perMember:true},{category:'DOCUMENT',label:'مدارک دفتر کفالت / وقت مراجعه',required:false,note:'در صورت الزام'},{category:'OTHER',label:'مدارک تکمیلی',required:false}] },
 SPECIAL_IDENTITY_VERIFICATION: { code:'P02', title:'تثبیت هویت ویژه', description:'برای دارنده برگه تثبیت هویت ویژه؛ بدون الزام تذکره شخصی در ثبت اولیه و با ارجاع تخصصی.', requiresSpecialistReview:true, family:false,
  fields:[{key:'specialIdentityDetails',label:'شرح اطلاعات تثبیت هویت',required:true},{key:'residenceDocumentDetails',label:'مشخصات اقامت ایران',required:true}],
  documents:[{category:'DOCUMENT',label:'برگه تثبیت هویت ویژه',required:true},{category:'RESIDENCE_DOC',label:'مدرک اقامت ایران',required:true},{category:'AMAYESH',label:'کارت آمایش / مدرک اقامت پذیرفته‌شده',required:false},{category:'RELATIVE_ID',label:'مدارک پشتیبان هویتی',required:false},{category:'OTHER',label:'مدارک تکمیلی',required:false}] },
 FAMILY_TO_EPASSPORT_CONVERSION: { code:'P03', title:'تبدیل پاسپورت خانواری به پاسپورت الکترونیکی', description:'یک پرونده خانوادگی اصلی و درخواست پاسپورت مستقل برای هر عضو واجد شرایط.', requiresSpecialistReview:false, family:true,
  fields:[{key:'familyHeadName',label:'نام سرپرست خانواده',required:true},{key:'oldFamilyPassportNo',label:'شماره پاسپورت خانواری (در صورت وجود)',required:false},{key:'familyMembersJson',label:'اعضای خانواده (JSON)',required:true}],
  documents:[{category:'PREV_PASSPORT',label:'سوابق / تصویر پاسپورت خانواری',required:true},{category:'RESIDENCE_DOC',label:'مدرک اقامت هر عضو',required:true,perMember:true},{category:'RELATIVE_ID',label:'مدارک نسبت خانوادگی',required:false,perMember:true},{category:'OTHER',label:'مدارک تکمیلی',required:false,perMember:true}] },
 STANDARD_VALID_TAZKIRA: { code:'P04', title:'پاسپورت عادی با تذکره معتبر', description:'برای دارنده تذکره الکترونیکی یا تذکره کاغذی دارای تأییدیه معتبر وزارت امور خارجه.', requiresSpecialistReview:false, family:false,
  fields:[{key:'firstName',label:'نام',required:true},{key:'lastName',label:'نام خانوادگی',required:true},{key:'fatherName',label:'نام پدر',required:true},{key:'grandfatherName',label:'نام پدربزرگ',required:true},{key:'dateOfBirth',label:'تاریخ تولد',required:true,type:'date'},{key:'tazkiraNumber',label:'شماره تذکره',required:true},{key:'tazkiraType',label:'نوع تذکره',required:true,type:'select',options:['ELECTRONIC','PAPER']},{key:'tazkiraIssuePlace',label:'محل صدور',required:true},{key:'tazkiraIssueDate',label:'تاریخ صدور',required:false,type:'date'},{key:'paperTazkiraVerified',label:'تأییدیه وزارت امور خارجه برای تذکره کاغذی',required:false,type:'select',options:['true','false']},{key:'residenceDocumentType',label:'نوع مدرک اقامت ایران',required:true},{key:'residenceDocumentNumber',label:'شماره مدرک اقامت',required:true},{key:'residenceValidUntil',label:'تاریخ اعتبار اقامت',required:true,type:'date'},{key:'address',label:'نشانی محل سکونت',required:true},{key:'city',label:'شهر',required:true},{key:'postalCode',label:'کد پستی',required:false}],
  documents:[{category:'TAZKIRA',label:'تذکره الکترونیکی یا کاغذی',required:true},{category:'DOCUMENT',label:'تأییدیه وزارت امور خارجه (برای تذکره کاغذی)',required:false},{category:'RESIDENCE_DOC',label:'مدرک اقامت معتبر ایران',required:true},{category:'PHOTO',label:'عکس استاندارد',required:true}] }
};
export function isPassportPath(value: unknown): value is PassportPath { return typeof value==='string' && (PASSPORT_PATHS as readonly string[]).includes(value); }
export function pathMeta(path: PassportPath) { return PATH_META[path]; }
const nonempty=(v:unknown)=>typeof v==='string'&&v.trim().length>0;
export function validatePassportPath(path:PassportPath, data:Record<string,unknown>, documents:string[]=[]):PassportValidation {
 const meta=PATH_META[path], errors:Record<string,string>={}, missing:string[]=[];
 for(const f of meta.fields){ if(f.required && !nonempty(data[f.key])) errors[f.key]=`${f.label} الزامی است.`; }
 const has=(category:string)=>documents.includes(category);
 for(const d of meta.documents){ if(d.required&&!d.perMember&&!has(d.category))missing.push(d.category); }
 if(path==='OLD_FAMILY_HANDWRITTEN'||path==='FAMILY_TO_EPASSPORT_CONVERSION'){
  let members:unknown[]=[];try{members=JSON.parse(String(data.familyMembersJson||'[]'))}catch{members=[]}
  if(!Array.isArray(members)||members.length===0)errors.familyMembersJson='حداقل یک عضو خانواده باید ثبت شود.';
  else members.forEach((m,i)=>{if(!m||typeof m!=='object'||!nonempty((m as Record<string,unknown>).fullName))errors[`familyMembers.${i}.fullName`]='نام عضو خانواده الزامی است.'; if(!nonempty((m as Record<string,unknown>).residenceDocument))errors[`familyMembers.${i}.residenceDocument`]='مدرک اقامت این عضو الزامی است.';});
  // The personal Tazkira is intentionally not required for either family path.
 }
 if(path==='SPECIAL_IDENTITY_VERIFICATION'){
  if(!has('DOCUMENT'))missing.push('DOCUMENT_SPECIAL_IDENTITY_CERTIFICATE');
  if(!has('RESIDENCE_DOC'))missing.push('RESIDENCE_DOC');
 }
 if(path==='STANDARD_VALID_TAZKIRA'){
  const type=data.tazkiraType;
  if(type!=='ELECTRONIC'&&type!=='PAPER')errors.tazkiraType='نوع تذکره معتبر انتخاب شود.';
  if(type==='PAPER'&&data.paperTazkiraVerified!=='true')errors.paperTazkiraVerified='تذکره کاغذی بدون تأییدیه معتبر وزارت امور خارجه قابل پذیرش نیست.';
  const validUntil=String(data.residenceValidUntil||'');if(validUntil&&/^\d{4}-\d{2}-\d{2}$/.test(validUntil)&&validUntil<new Date().toISOString().slice(0,10))errors.residenceValidUntil='مدرک اقامت منقضی شده است؛ پرونده باید اصلاح یا بررسی شود.';
  if(!has('TAZKIRA'))missing.push('TAZKIRA');if(!has('RESIDENCE_DOC'))missing.push('RESIDENCE_DOC');if(!has('PHOTO'))missing.push('PHOTO');if(type==='PAPER'&&!has('DOCUMENT'))missing.push('TAZKIRA_MFA_VERIFICATION');
 }
 return {ok:Object.keys(errors).length===0&&missing.length===0,errors,missingDocuments:[...new Set(missing)],requiresSpecialistReview:meta.requiresSpecialistReview};
}
export function initialPassportWorkflow(path:PassportPath):string[] { const base=['DRAFT','SUBMITTED','DOCUMENT_REVIEW']; if(path==='SPECIAL_IDENTITY_VERIFICATION')return [...base,'SPECIAL_IDENTITY_REVIEW','SUPERVISOR_REVIEW','ELIGIBILITY_REVIEW','APPOINTMENT','BIOMETRIC','FINAL_APPROVAL','ISSUANCE','DELIVERY']; if(path==='OLD_FAMILY_HANDWRITTEN')return [...base,'FAMILY_PASSPORT_REVIEW','MEMBER_IDENTITY_REVIEW','APPOINTMENT','BIOMETRIC','APPROVAL','ISSUANCE','DELIVERY']; if(path==='FAMILY_TO_EPASSPORT_CONVERSION')return [...base,'FAMILY_REVIEW','MEMBER_IDENTITY_REVIEW','MEMBER_APPOINTMENT','MEMBER_BIOMETRIC','MEMBER_APPROVAL','MEMBER_ISSUANCE','MEMBER_DELIVERY']; return [...base,'IDENTITY_REVIEW','RESIDENCE_REVIEW','APPOINTMENT','BIOMETRIC','APPROVAL','ISSUANCE','DELIVERY']; }
