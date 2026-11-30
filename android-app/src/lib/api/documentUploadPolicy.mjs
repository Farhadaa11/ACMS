const MAX_BYTES = 5 * 1024 * 1024;
/** Images only. PDFs and every other type are rejected. `.jfif`/`.jpe` are JPEG variants produced by some cameras and browsers. */
const MIME_EXTENSIONS = Object.freeze({
  'image/jpeg': ['.jpg', '.jpeg', '.jfif', '.jpe'],
  'image/png': ['.png'],
});
/** The only identity documents the mobile app uploads. Keys are the server's own Document.category values (see lib/service-docs-core.ts). `aspect` ranges (width/height) are plausibility hints, not proof. */
export const DOCUMENT_KINDS = Object.freeze({
  TAZKIRA: { label: 'تذکره الکترونیکی افغانستان', aspect: [1.4, 1.8] },
  PASSPORT: { label: 'صفحه اطلاعات پاسپورت افغانستان', aspect: [0.55, 0.95] },
  AMAYESH: { label: 'کارت اقامت موقت اتباع خارجی ایران (آمایش)', aspect: [1.4, 1.8] },
});
const CONTROL = /[\u0000-\u001f\u007f]/;
const MIN_LONG_SIDE = 600;

/** Client-side upload policy only; the server must independently validate content and classify the document. */
export function validateDocumentUploadMetadata(file, maxBytes = MAX_BYTES) {
  if (!file || typeof file !== 'object' || Array.isArray(file)) throw new Error('UPLOAD_FILE_INVALID');
  if (typeof file.name !== 'string' || !file.name.trim() || file.name.length > 180 || /[\\/]/.test(file.name) || CONTROL.test(file.name)) throw new Error('UPLOAD_FILENAME_INVALID');
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > maxBytes) throw new Error('UPLOAD_SIZE_INVALID');
  if (typeof file.type !== 'string') throw new Error('UPLOAD_MIME_NOT_ALLOWED');
  const mime = file.type.toLowerCase();
  const allowedExtensions = MIME_EXTENSIONS[mime];
  if (!allowedExtensions) throw new Error('UPLOAD_MIME_NOT_ALLOWED');
  const dot = file.name.lastIndexOf('.');
  const extension = dot < 0 ? '' : file.name.slice(dot).toLowerCase();
  if (!allowedExtensions.includes(extension)) throw new Error('UPLOAD_EXTENSION_MISMATCH');
  return { name: file.name.trim(), size: file.size, type: mime };
}
/** Detects the real image type from the first bytes (Uint8Array/ArrayBuffer). Returns 'image/jpeg' | 'image/png' | null. */
export function sniffImageType(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 8 && png.every((v, i) => b[i] === v)) return 'image/png';
  return null;
}
export function validateDocumentKind(kind) {
  if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(DOCUMENT_KINDS, kind)) throw new Error('UPLOAD_KIND_NOT_ALLOWED');
  return kind;
}
/** Soft quality hints shown to the user; they never replace server-side classification. */
export function documentQualityHints(kind, width, height) {
  validateDocumentKind(kind);
  const hints = [];
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return ['DIMENSIONS_UNKNOWN'];
  if (Math.max(width, height) < MIN_LONG_SIDE) hints.push('LOW_RESOLUTION');
  const ratio = width / height;
  const [lo, hi] = DOCUMENT_KINDS[kind].aspect;
  if (ratio < lo || ratio > hi) hints.push('UNEXPECTED_ASPECT_RATIO');
  return hints;
}
