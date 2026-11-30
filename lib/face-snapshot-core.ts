// عکس ثابت چهره هنگام تأیید هویت با چهرهٔ زنده؛ منطق خالص (بدون دیتابیس/فایل) تا قابل آزمون باشد.
// این عکس «مدرک بررسی انسانی» است، نه مبنای تصمیم احراز هویت؛ تصمیم همچنان از شواهد مرحله‌ای سرور می‌آید.

export const FACE_CAPTURE_CATEGORY = 'FACE_CAPTURE';
export const SNAPSHOT_MAX_BYTES = 300 * 1024;          // پس از decode
export const SNAPSHOT_MIN_BYTES = 2 * 1024;            // تصویر خالی/مخدوش را رد می‌کند
export const SNAPSHOT_MAX_AGE_MS = 24 * 3600_000;      // ضمیمهٔ خودکار فقط به تأیید هویتِ تازه
export const MAX_ATTACH_REQUESTS = 20;
/** پرونده‌های پایانی عکس جدید نمی‌گیرند. */
export const CLOSED_REQUEST_STATUSES = ['COMPLETED', 'REJECTED', 'ARCHIVED', 'ISSUED', 'READY_FOR_PICKUP'] as const;

const RE = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/;

/** فقط JPEG با امضای واقعی (FFD8FF) و اندازهٔ مجاز؛ هر ورودی دیگر null. */
export function parseSnapshotDataUrl(v: unknown): Buffer | null {
  if (typeof v !== 'string' || v.length > Math.ceil((SNAPSHOT_MAX_BYTES * 4) / 3) + 64) return null;
  const m = RE.exec(v);
  if (!m) return null;
  const b = Buffer.from(m[1], 'base64');
  if (b.length < SNAPSHOT_MIN_BYTES || b.length > SNAPSHOT_MAX_BYTES) return null;
  if (b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  return b;
}

export type SnapPointer = { stored: string; sha256: string; size: number; at: number };
const isPtr = (x: any): x is SnapPointer =>
  !!x && typeof x.stored === 'string' && /^[a-f0-9]{32}$/.test(x.stored) && typeof x.sha256 === 'string' && Number.isFinite(x.size) && Number.isFinite(x.at);

/** اشارهگر عکس را بدون دست‌زدن به بقیهٔ کلیدهای progress (که ماشین چالش می‌نویسد) می‌خواند. */
export function readSnapPointer(progressJson: string | null | undefined): SnapPointer | null {
  try { const o = JSON.parse(progressJson || '{}'); return isPtr(o?.snap) ? o.snap : null; } catch { return null; }
}
export function withSnapPointer(progressJson: string | null | undefined, ptr: SnapPointer | null): string {
  let o: any = {};
  try { o = JSON.parse(progressJson || '{}') || {}; } catch { o = {}; }
  if (typeof o !== 'object' || Array.isArray(o)) o = {};
  if (ptr) o.snap = ptr; else delete o.snap;
  return JSON.stringify(o);
}
/** آیا این عکس هنوز برای ضمیمهٔ خودکار تازه است؟ */
export const snapshotIsFresh = (ptr: SnapPointer, now = Date.now()) => now - ptr.at >= 0 && now - ptr.at <= SNAPSHOT_MAX_AGE_MS;
export const isOpenRequestStatus = (s: string) => !(CLOSED_REQUEST_STATUSES as readonly string[]).includes(s);
/** نام فایل مدرک: بدون اطلاعات شخصی. */
export const snapshotFileName = (at: number) => `face-capture-${new Date(at).toISOString().slice(0, 16).replace(/[-:T]/g, '')}.jpg`;
