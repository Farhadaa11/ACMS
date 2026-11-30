const MAX_ITEMS = 200;
const MAX_BYTES = 5 * 1024 * 1024;
const statuses = new Set(['uploaded', 'under_review', 'approved', 'rejected', 'missing']);
const text = (v, max = 256) => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !/[\u0000-\u001f]/.test(v);
const mime = new Set(['application/pdf', 'image/jpeg', 'image/png']);
function parseDoc(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !text(v.id,128) || !text(v.originalName,255) || !text(v.mimeType,100) || !mime.has(v.mimeType) || !Number.isInteger(v.size) || v.size < 0 || v.size > MAX_BYTES || !text(v.category,64) || !Number.isInteger(v.version) || v.version < 1 || !statuses.has(v.status)) throw new Error('اطلاعات مدرک نامعتبر است.');
  if (v.createdAt !== undefined && (typeof v.createdAt !== 'string' || !Number.isFinite(Date.parse(v.createdAt)))) throw new Error('تاریخ ثبت مدرک نامعتبر است.');
  if (v.reviewNote !== undefined && v.reviewNote !== null && (typeof v.reviewNote !== 'string' || v.reviewNote.length > 500 || /[\u0000-\u001f]/.test(v.reviewNote))) throw new Error('توضیح بازبینی مدرک نامعتبر است.');
  return { id:v.id, originalName:v.originalName, mimeType:v.mimeType, size:v.size, category:v.category, version:v.version, status:v.status, ...(v.reviewNote !== undefined ? {reviewNote:v.reviewNote} : {}), ...(v.createdAt ? {createdAt:v.createdAt} : {}) };
}
function parseChecklist(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !text(v.code,64) || typeof v.required !== 'boolean' || !statuses.has(v.status)) throw new Error('آیتم فهرست مدارک نامعتبر است.');
  return { code:v.code, required:v.required, status:v.status };
}
export function parseDocumentsResponse(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.docs) || !Array.isArray(value.checklist) || value.docs.length > MAX_ITEMS || value.checklist.length > MAX_ITEMS) throw new Error('ساختار پاسخ مدارک معتبر نیست.');
  const docs = value.docs.map(parseDoc), checklist = value.checklist.map(parseChecklist);
  const docIds = new Set(); for (const d of docs) { if (docIds.has(d.id)) throw new Error('شناسه تکراری مدرک.'); docIds.add(d.id); }
  const codes = new Set(); for (const c of checklist) { if (codes.has(c.code)) throw new Error('کد تکراری در فهرست مدارک.'); codes.add(c.code); }
  if (value.serviceTitle !== undefined && !text(value.serviceTitle,240)) throw new Error('عنوان خدمت نامعتبر است.');
  if (value.trackingCode !== undefined && !text(value.trackingCode,64)) throw new Error('کد پیگیری نامعتبر است.');
  return { docs, checklist, ...(value.serviceTitle !== undefined ? {serviceTitle:value.serviceTitle} : {}), ...(value.trackingCode !== undefined ? {trackingCode:value.trackingCode} : {}) };
}
