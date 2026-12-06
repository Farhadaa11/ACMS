// هستهٔ خالص اعتبارسنجی آپلود مدارک: نوع واقعی (magic bytes) در برابر نوع/پسوند اعلام‌شده، سقف حجم، سقف صفحات PDF
// و رد PDFهای دارای محتوای فعال. (اسکن بدافزار ClamAV و بازکدگذاری تصویر با sharp در لایهٔ مسیر انجام می‌شود.)
export function requiresAntivirus(nodeEnv: string | undefined, flag: string | undefined): boolean {
  return nodeEnv === 'production' || flag === '1';
}

export function canApproveScannedFile(scan: string, nodeEnv: string | undefined, flag: string | undefined): boolean {
  return requiresAntivirus(nodeEnv, flag) ? scan === 'CLEAN' : scan === 'CLEAN' || scan === 'NOT_SCANNED';
}

export const UPLOAD_LIMITS = { maxBytes: 5 * 1024 * 1024, maxPdfPages: 10, maxImagePixels: 40_000_000, maxImageSide: 10_000, maxDocsPerMember: 16 } as const;

export type Sniffed = { mime: 'application/pdf' | 'image/jpeg' | 'image/png'; ext: 'pdf' | 'jpg' | 'png' };
export function sniffKind(b: Buffer): Sniffed | null {
  if (b.length > 5 && b.subarray(0, 5).toString('latin1') === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  return null;
}

const EXT_OK: Record<string, Sniffed['ext']> = { jpg: 'jpg', jpeg: 'jpg', png: 'png', pdf: 'pdf' };
/** پسوند نهایی نام فایل؛ نام با پسوند دوگانهٔ خطرناک (a.php.jpg) یا بدون پسوند رد می‌شود. */
export function extensionOf(name: string): Sniffed['ext'] | null {
  const base = name.split(/[\\/]/).pop() || '';
  const parts = base.toLowerCase().split('.');
  if (parts.length < 2) return null;
  const danger = /^(php\d?|phtml|jsp|asp|aspx|exe|dll|bat|cmd|com|sh|js|mjs|html?|svg|swf|jar|vbs|ps1|scr|msi|py|pl|rb)$/;
  if (parts.slice(1, -1).some(p => danger.test(p)) || danger.test(parts[parts.length - 1])) return null;
  return EXT_OK[parts[parts.length - 1]] ?? null;
}

export type PdfCheck = { ok: true; pages: number; hasCompressedStreams?: boolean } | { ok: false; reason: string };
const ACTIVE = ['/JavaScript', '/JS', '/Launch', '/OpenAction', '/AA', '/EmbeddedFile', '/RichMedia', '/XFA', '/SubmitForm', '/ImportData', '/GoToR', '/GoToE'];
const COMPRESSED_FILTERS = ['/FlateDecode', '/LZWDecode', '/ASCII85Decode', '/ASCIIHexDecode', '/RunLengthDecode', '/CCITTFaxDecode', '/JBIG2Decode', '/DCTDecode', '/JPXDecode', '/Crypt'];
/**
 * بررسی ساختاری PDF بدون وابستگی: انتهای %%EOF، رمزگذاری‌نشده، بدون محتوای فعال، شمارش صفحات.
 * محدودیت شناخته‌شده: اگر اشیاء در ObjStm فشرده باشند توکن‌های محتوای فعال دیدن نمی‌شوند؛ در آن حالت
 * ClamAV (CLAMD_HOST) خط دفاع مستقل است و در Production فیلتر‌های فشرده باید از طریق آنتی‌ویروس تایید شوند.
 */
export function inspectPdf(b: Buffer, maxPages: number = UPLOAD_LIMITS.maxPdfPages): PdfCheck {
  const raw = b.toString('latin1');
  // نام‌های PDF می‌توانند با #xx کدگذاری شوند (/Launc#68 = /Launch)؛ برای تشخیص، پیش از تطبیق باز می‌شوند.
  const txt = raw.replace(/#([0-9A-Fa-f]{2})/g, (_m, h) => String.fromCharCode(parseInt(h, 16)));
  if (!raw.slice(-2048).includes('%%EOF')) return { ok: false, reason: 'PDF ناقص یا آسیب‌دیده است.' };
  if (/\/Encrypt\b/.test(txt)) return { ok: false, reason: 'PDF رمزگذاری‌شده پذیرفته نمی‌شود.' };
  for (const k of ACTIVE) if (new RegExp(k.replace('/', '\\/') + '(?![A-Za-z0-9])').test(txt)) return { ok: false, reason: 'PDF دارای محتوای فعال (اسکریپت/پیوست/اجرا) است و پذیرفته نمی‌شود.' };
  // تشخیص فیلترهای فشرده — محتوای فعال ممکن است در Stream‌های فشرده پنهان باشد
  const hasCompressedStreams = COMPRESSED_FILTERS.some(f => txt.includes(f));
  const leaf = (txt.match(/\/Type\s*\/Page(?![A-Za-z])/g) || []).length;
  const counts = [...txt.matchAll(/\/Type\s*\/Pages[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages/g)].map(m => Number(m[1] ?? m[2]));
  const declared = counts.length ? Math.max(...counts) : 0;
  const pages = Math.max(leaf, declared);
  if (pages < 1) return { ok: false, reason: 'تعداد صفحات PDF قابل‌تأیید نیست.' };
  if (pages > maxPages) return { ok: false, reason: `PDF حداکثر ${maxPages} صفحه می‌تواند باشد.` };
  return { ok: true, pages, hasCompressedStreams };
}

export type UploadVerdict = { ok: true; kind: Sniffed; pages?: number; hasCompressedStreams?: boolean } | { ok: false; status: 400 | 413 | 415; error: string };
export function validateUpload(i: { bytes: Buffer; declaredMime: string; fileName: string; maxBytes?: number }): UploadVerdict {
  const max = i.maxBytes ?? UPLOAD_LIMITS.maxBytes;
  if (i.bytes.length < 1) return { ok: false, status: 400, error: 'فایل خالی است.' };
  if (i.bytes.length > max) return { ok: false, status: 413, error: `حجم فایل بیش از ${Math.floor(max / 1048576)} مگابایت است.` };
  const kind = sniffKind(i.bytes);
  if (!kind) return { ok: false, status: 415, error: 'فقط فایل واقعی PDF، JPEG یا PNG پذیرفته می‌شود.' };
  const ext = extensionOf(i.fileName);
  if (!ext || ext !== kind.ext) return { ok: false, status: 415, error: 'پسوند فایل با محتوای واقعی آن یکسان نیست.' };
  const declared = (i.declaredMime || '').toLowerCase();
  if (declared && declared !== 'application/octet-stream' && declared !== kind.mime) return { ok: false, status: 415, error: 'نوع اعلام‌شدهٔ فایل با محتوای واقعی آن یکسان نیست.' };
  if (kind.mime === 'application/pdf') {
    const p = inspectPdf(i.bytes);
    if (!p.ok) return { ok: false, status: 415, error: p.reason };
    return { ok: true, kind, pages: p.pages };
  }
  return { ok: true, kind };
}
