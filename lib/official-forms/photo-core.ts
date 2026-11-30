// Stage 48 — هستهٔ عکس پرسنلی فرم‌های رسمی (خالص، بدون وابستگی؛ برش واقعی با sharp تزریق می‌شود).
// اندازهٔ عکس از «کادر عکس» همان فرم رسمی می‌آید (۴×۵ سانتی‌متر ⇒ نسبت ۴:۵)؛ برش همیشه با همان نسبت انجام می‌شود تا صورت کشیده نشود.
export const CM_TO_PT = 72 / 2.54;
export const PHOTO_CM = { w: 4, h: 5 } as const;                 // طبق فرم‌های رسمی ارائه‌شده
export const PHOTO_ASPECT = PHOTO_CM.w / PHOTO_CM.h;               // 0.8
export const PHOTO_OUT_PX = { w: 472, h: 591 } as const;          // ≈ ۳۰۰dpi برای ۴×۵cm
export const PHOTO_MIN_PX = { w: 300, h: 375 } as const;          // کمتر از این برای چاپ کیفیت ندارد
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_MIME = ['image/jpeg', 'image/png'] as const;

export class PhotoError extends Error { constructor(public code: string, msg: string) { super(msg); } }

export type ImageInfo = { mime: 'image/jpeg' | 'image/png'; width: number; height: number };
/** نوع و ابعاد را از «بایت‌های واقعی» می‌خواند (نه از نام/MIME ادعایی کلاینت). */
export function sniffImage(b: Uint8Array): ImageInfo {
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { mime: 'image/png', width: dv.getUint32(16), height: dv.getUint32(20) };
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { mime: 'image/jpeg', height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8] };
      i += 2 + ((b[i + 2] << 8) | b[i + 3]);
    }
  }
  throw new PhotoError('BAD_TYPE', 'فقط عکس JPEG یا PNG پذیرفته می‌شود.');
}

export function validatePhotoFile(b: Uint8Array): ImageInfo {
  if (b.length === 0) throw new PhotoError('EMPTY', 'فایل خالی است.');
  if (b.length > PHOTO_MAX_BYTES) throw new PhotoError('TOO_BIG', 'حجم عکس بیش از ۵ مگابایت است.');
  const info = sniffImage(b);
  if (!Number.isInteger(info.width) || !Number.isInteger(info.height) || info.width < 1 || info.height < 1) throw new PhotoError('BAD_DIMS', 'ابعاد عکس نامعتبر است.');
  if (info.width < PHOTO_MIN_PX.w || info.height < PHOTO_MIN_PX.h) throw new PhotoError('TOO_SMALL', `عکس خیلی کوچک است؛ حداقل ${PHOTO_MIN_PX.w}×${PHOTO_MIN_PX.h} پیکسل.`);
  if (info.width * info.height > 50_000_000) throw new PhotoError('TOO_LARGE_PIXELS', 'ابعاد عکس بیش از حد بزرگ است.');
  return info;
}

/** ناحیهٔ برش به‌صورت کسری از تصویر (۰..۱) تا به رزولوشن وابسته نباشد. */
export type Crop = { x: number; y: number; w: number; h: number };
const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** برش پیش‌فرض: بزرگ‌ترین مستطیل ۴:۵ در مرکز تصویر (بدون کشیدگی). */
export function defaultCrop(img: { width: number; height: number }): Crop {
  const imgAspect = img.width / img.height;
  if (imgAspect > PHOTO_ASPECT) { const w = (img.height * PHOTO_ASPECT) / img.width; return { x: (1 - w) / 2, y: 0, w, h: 1 }; }
  const h = (img.width / PHOTO_ASPECT) / img.height; return { x: 0, y: (1 - h) / 2, w: 1, h };
}

/** برش کاربر را می‌پذیرد فقط اگر داخل تصویر باشد و نسبت ۴:۵ را (با تلورانس ۲٪) حفظ کند؛ در غیر این صورت رد می‌شود، نه اصلاح بی‌صدا. */
export function validateCrop(c: unknown, img: { width: number; height: number }): Crop {
  const o = c as Crop;
  if (!o || !fin(o.x) || !fin(o.y) || !fin(o.w) || !fin(o.h)) throw new PhotoError('BAD_CROP', 'ناحیهٔ برش نامعتبر است.');
  const eps = 1e-6;
  if (o.x < -eps || o.y < -eps || o.w <= 0 || o.h <= 0 || o.x + o.w > 1 + eps || o.y + o.h > 1 + eps) throw new PhotoError('CROP_OUT', 'ناحیهٔ برش از تصویر بیرون است.');
  const pxW = o.w * img.width, pxH = o.h * img.height;
  if (pxW < PHOTO_MIN_PX.w * 0.8 || pxH < PHOTO_MIN_PX.h * 0.8) throw new PhotoError('CROP_SMALL', 'ناحیهٔ برش برای چاپ خیلی کوچک است.');
  if (Math.abs(pxW / pxH - PHOTO_ASPECT) / PHOTO_ASPECT > 0.02) throw new PhotoError('CROP_ASPECT', 'نسبت برش باید ۴ به ۵ باشد تا صورت کشیده نشود.');
  return { x: Math.max(0, o.x), y: Math.max(0, o.y), w: o.w, h: o.h };
}

/** مستطیل پیکسلی صحیح برای sharp.extract (همیشه داخل تصویر). */
export function cropToPixels(c: Crop, img: { width: number; height: number }) {
  const left = Math.min(img.width - 1, Math.max(0, Math.round(c.x * img.width)));
  const top = Math.min(img.height - 1, Math.max(0, Math.round(c.y * img.height)));
  const width = Math.max(1, Math.min(img.width - left, Math.round(c.w * img.width)));
  const height = Math.max(1, Math.min(img.height - top, Math.round(c.h * img.height)));
  return { left, top, width, height };
}

/** برش + تغییر اندازه به ۴×۵cm@300dpi با sharp تزریق‌شده؛ خروجی JPEG. اصل فایل دست‌نخورده می‌ماند (نسخهٔ پردازش‌شده جداست). */
export async function renderCroppedPhoto(input: Uint8Array, crop: Crop | null, loadSharp: () => Promise<any>): Promise<{ data: Buffer; width: number; height: number; crop: Crop }> {
  const info = validatePhotoFile(input);
  const c = crop ? validateCrop(crop, info) : defaultCrop(info);
  const sharp = await loadSharp();
  const r = await sharp(Buffer.from(input), { limitInputPixels: 50_000_000 }).rotate().extract(cropToPixels(c, info))
    .resize({ width: PHOTO_OUT_PX.w, height: PHOTO_OUT_PX.h, fit: 'fill' }).jpeg({ quality: 92 }).toBuffer({ resolveWithObject: true });
  if (!r || !Buffer.isBuffer(r.data) || r.data.length < 1 || r.info?.width !== PHOTO_OUT_PX.w || r.info?.height !== PHOTO_OUT_PX.h) throw new PhotoError('DECODE_FAIL', 'پردازش عکس ناموفق بود.');
  return { data: r.data, width: r.info.width, height: r.info.height, crop: c };
}

/** رکورد انتخاب/تأیید عکس برای یک درخواست؛ به نسخهٔ مشخصی از سند PHOTO و هش آن وصل است (جایگزینی عکس ⇒ نیاز به تأیید مجدد). */
export type PhotoSelection = { documentId: string; version: number; sha256: string; crop: Crop; confirmedAt: string };
export function photoSelectionValid(sel: PhotoSelection | null | undefined, latest: { id: string; version: number; sha256?: string | null; status?: string; scan?: string | null } | null | undefined): boolean {
  if (!sel || !latest) return false;
  if (latest.status === 'REJECTED' || latest.status === 'NEEDS_CORRECTION') return false;
  if (latest.scan === 'INFECTED' || latest.scan === 'ERROR') return false;
  if (process.env.NODE_ENV === 'production' && latest.scan !== 'CLEAN') return false;
  if (sel.documentId !== latest.id || sel.version !== latest.version) return false;
  return !latest.sha256 || sel.sha256 === latest.sha256;   // اگر هش در DB هست، باید با هش هنگام تأیید یکی باشد
}
