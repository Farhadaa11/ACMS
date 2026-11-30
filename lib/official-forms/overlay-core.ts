// Stage 46 — پر کردن فرم رسمی PDF خدمات کنسولی: خودِ فرم رسمی (تصویر صفحه) پس‌زمینه می‌ماند و فقط مقدارها روی آن درج می‌شوند.
// خروجی HTML A4 است (مرورگر ← چاپ/ذخیره به PDF؛ همان روش case-sheet-core). شکل‌دهی فارسی/پشتو را مرورگر انجام می‌دهد.
// ⚠ ساختار/عنوان/ترتیب فیلدهای فرم رسمی تغییر نمی‌کند؛ هیچ مهر یا امضایی جعل نمی‌شود (فقط تصویری که کاربر/سامانه واقعاً دارد).
import { safeSignatureDataUri } from './signature-core';
export const PAGE_W = 595.92, PAGE_H = 842.88; // pt (A4 فرم‌های رسمی)

export type TextField = { kind: 'text'; key: string; x1: number; x2: number; y: number; rtl?: boolean; size?: number; multiline?: { y2: number } };
export type CheckField = { kind: 'check'; key: string; is: string; x: number; y: number };   // x,y = مرکز کادر انتخاب
export type ImageField = { kind: 'image'; key: string; x: number; y: number; w: number; h: number; fit?: 'cover' | 'contain' };
/** جدول چندردیفی (شاهد/ورثه/اقارب): ظرفیت = rows؛ ردیف‌های بیشتر در صفحهٔ پیوست همین فرم می‌آیند (هیچ ردیفی حذف نمی‌شود). */
export type TableCol = { key: string; label: string; x1: number; x2: number; rtl?: boolean };
export type TableField = { kind: 'table'; key: string; title: string; top: number; rowH: number; rows: number; cols: TableCol[]; size?: number };
/** متن ثابت (برچسب) برای فرم‌های ساخته‌شدهٔ سامانه؛ فرم‌های رسمی (پس‌زمینهٔ تصویری) از آن استفاده نمی‌کنند. */
export type LabelField = { kind: 'label'; text: string; x1: number; x2: number; y: number; size?: number; bold?: boolean; center?: boolean; rule?: boolean };
export type Field = TextField | CheckField | ImageField | TableField | LabelField;
export type TableRows = Record<string, FormData[]>;
export type FormPage = { bg: string; fields: Field[]; dir?: 'rtl' | 'ltr' }; // dir = جهت صفحهٔ فرم (دری/پشتو rtl، انگلیسی ltr): تراز مقدار به سمت برچسب
export type FormSpec = { code: string; title: string; pages: FormPage[] };
export type FormData = Record<string, string | undefined>;

export const escapeHtml = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** فقط تصویر data:image/png|jpeg یا مسیر داخلی /... پذیرفته می‌شود؛ هیچ URL خارجی یا اسکریپتی نه. */
export const safeImageSrc = (v?: string) => !!v && (/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v) || /^\/[A-Za-z0-9/_.\-]+\.(png|jpg|jpeg)$/.test(v) || safeSignatureDataUri(v) !== null) ? v : null; // SVG فقط اگر همان قالب ساخته‌شدهٔ سامانه برای امضا باشد
const hasRtl = (s: string) => /[\u0590-\u08FF\uFB50-\uFEFF]/.test(s);
/** تخمین ساده‌ی عرض برای کوچک‌کردن کنترل‌شده‌ی متن بلند (حداقل ۶pt)؛ متن هرگز از کادر بیرون نمی‌زند. */
export function fitSize(text: string, boxW: number, base = 9.5, min = 6): number {
  const w = Math.max(1, [...text].length) * base * 0.6;
  return w <= boxW ? base : Math.max(min, Math.floor((base * boxW / w) * 10) / 10);
}

/** اندازهٔ قلم چندخطی چنان که متن در ارتفاع کادر جا شود (حداقل ۵pt). */
export function fitBlock(text: string, w: number, h: number, base = 9, min = 5): number {
  for (let s = base; s > min; s = Math.round((s - 0.25) * 100) / 100) { const lines = Math.ceil(([...text].length * s * 0.6) / w); if (lines * s * 1.5 <= h) return s; }
  return min;
}
function renderField(f: Field, data: FormData, pageDir: 'rtl' | 'ltr', rows: TableRows = {}): string {
  if (f.kind === 'table') return renderTable(f, rows[f.key] ?? [], pageDir);
  if (f.kind === 'label') { const sz = f.size ?? 9.5, w = f.x2 - f.x1; return `<div class="tx" dir="rtl" style="left:${f.x1}pt;top:${f.y - sz * 1.15}pt;width:${w}pt;font-size:${sz}pt;font-weight:${f.bold ? 700 : 500};color:#111;text-align:${f.center ? 'center' : pageDir === 'rtl' ? 'right' : 'left'}">${escapeHtml(f.text)}</div>${f.rule ? `<div style="position:absolute;left:${f.x1 - 290}pt;top:${f.y + 4}pt;width:${w + 290}pt;border-top:.5pt solid #9aa3b5"></div>` : ''}`; }
  const v = (data[f.key] ?? '').toString().trim();
  if (!v) return '';
  if (f.kind === 'check') return v === f.is ? `<i class="ck" style="left:${f.x - 5}pt;top:${f.y - 8}pt">✓</i>` : '';
  if (f.kind === 'image') { const src = safeImageSrc(v); return src ? `<img class="im${f.key === 'signature' ? ' sg' : ''}" alt="" src="${escapeHtml(src)}" style="left:${f.x}pt;top:${f.y}pt;width:${f.w}pt;height:${f.h}pt;object-fit:${f.fit || 'contain'}">` : ''; }
  const w = f.x2 - f.x1;
  const rtl = f.rtl ?? hasRtl(v);
  if (f.multiline) {
    const h = f.multiline.y2 - f.y, size = fitBlock(v, w, h, f.size ?? 9);
    return `<div class="tx ml" dir="${rtl ? 'rtl' : 'ltr'}" style="left:${f.x1}pt;top:${f.y}pt;width:${w}pt;height:${h}pt;font-size:${size}pt;text-align:${pageDir === 'rtl' ? 'right' : 'left'}">${escapeHtml(v)}</div>`;
  }
  const size = fitSize(v, w, f.size ?? 9.5);
  return `<div class="tx" dir="${rtl ? 'rtl' : 'ltr'}" style="left:${f.x1}pt;top:${f.y - size * 1.15}pt;width:${w}pt;font-size:${size}pt;text-align:${pageDir === 'rtl' ? 'right' : 'left'}">${escapeHtml(v)}</div>`;
}


const cellVal = (v: unknown) => String(v ?? '').trim();
function renderTable(f: TableField, all: FormData[], pageDir: 'rtl' | 'ltr'): string {
  const base = f.size ?? 8.5;
  return all.slice(0, f.rows).map((row, i) => f.cols.map(c => {
    const v = cellVal(row[c.key]); if (!v) return '';
    const w = c.x2 - c.x1 - 4, size = fitSize(v, w, base, 5.5), rtl = c.rtl ?? hasRtl(v);
    const top = f.top + i * f.rowH + (f.rowH - size * 1.15) / 2;
    return `<div class="tx" dir="${rtl ? 'rtl' : 'ltr'}" style="left:${c.x1 + 2}pt;top:${top}pt;width:${w}pt;font-size:${size}pt;text-align:${pageDir === 'rtl' ? 'right' : 'left'}">${escapeHtml(v)}</div>`;
  }).join('')).join('');
}
/** ردیف‌های مازاد بر ظرفیت فرم → صفحهٔ پیوست (جدول ساده با همان ستون‌ها)؛ بدون ردیف مازاد، رشتهٔ خالی. */
export function renderAttachmentHtml(spec: FormSpec, rows: TableRows, fileNo?: string, pages?: number[]): string {
  const out: string[] = [];
  for (const [pi, pg] of spec.pages.entries()) for (const f of pg.fields) {
    if (pages && !pages.includes(pi)) continue; // فقط صفحه‌هایی که واقعاً چاپ می‌شوند
    if (f.kind !== 'table') continue;
    const extra = (rows[f.key] ?? []).slice(f.rows).filter(r => f.cols.some(c => cellVal(r[c.key])));
    if (!extra.length) continue;
    const dir = pg.dir ?? 'ltr';
    out.push(`<section class="pg att" dir="${dir}"><h2>${escapeHtml(f.title)} — ${escapeHtml(spec.title)}${fileNo ? ` — ${escapeHtml(fileNo)}` : ''}</h2><table><thead><tr>${f.cols.map(c => `<th>${escapeHtml(c.label)}</th>`).join('')}</tr></thead><tbody>${extra.map((r, i) => `<tr>${f.cols.map(c => `<td>${escapeHtml(cellVal(r[c.key]))}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="an">${extra.length} · ردیف ${f.rows + 1}–${f.rows + extra.length}</p></section>`);
  }
  return out.join('');
}

export function renderPageHtml(page: FormPage, data: FormData, rows: TableRows = {}): string {
  return `<section class="pg"><img class="bg" alt="" src="${escapeHtml(page.bg)}">${page.fields.map(f => renderField(f, data, page.dir ?? 'ltr', rows)).join('')}</section>`;
}

/** pages = اندیس صفحه‌ها (۰-پایه)؛ پیش‌فرض همه. */
export function renderFormHtml(spec: FormSpec, data: FormData, opts: { pages?: number[]; fontFamily?: string; rows?: TableRows } = {}): string {
  const idx = opts.pages ?? spec.pages.map((_, i) => i);
  const font = opts.fontFamily ?? "'Vazirmatn','Noto Naskh Arabic','Noto Sans Arabic','DejaVu Sans',Tahoma,sans-serif";
  return `<!doctype html><html lang="fa"><head><meta charset="utf-8"><title>${escapeHtml(spec.title)}</title><style>
@page{size:${PAGE_W}pt ${PAGE_H}pt;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pg{position:relative;width:${PAGE_W}pt;height:${PAGE_H}pt;overflow:hidden;page-break-after:always;break-after:page}.pg:last-child{page-break-after:auto;break-after:auto}
.bg{position:absolute;left:0;top:0;width:${PAGE_W}pt;height:${PAGE_H}pt}
.tx{position:absolute;font-family:${font};color:#0a1f5c;line-height:1.15;white-space:nowrap;font-weight:500;letter-spacing:.1pt;text-rendering:geometricPrecision;-webkit-font-smoothing:antialiased}
.tx.ml{white-space:normal;line-height:1.5}
.ck{position:absolute;font-style:normal;font-family:'DejaVu Sans',sans-serif;font-size:13pt;line-height:1;color:#0a1f5c;font-weight:900;text-shadow:.35pt 0 #0a1f5c,0 .35pt #0a1f5c}
.im{position:absolute;background:#fff;outline:.6pt solid #1f3a8a;outline-offset:-.3pt;mix-blend-mode:normal}\n.im.sg{background:transparent;outline:none;mix-blend-mode:multiply}
.att{padding:48pt 40pt;font-family:${font};color:#0b1f4d}.att h2{font-size:12pt;margin:0 0 14pt}.att table{width:100%;border-collapse:collapse;font-size:9pt}.att th,.att td{border:.6pt solid #667;padding:4pt 5pt;text-align:start}.att th{background:#e8edf7}.att .an{font-size:8pt;color:#556;margin-top:8pt}
@media screen{body{background:linear-gradient(#e9edf3,#d9e0ee);padding:16px 0}.pg{margin:0 auto 18px;box-shadow:0 12px 34px -10px rgba(15,27,61,.45);border-radius:4px}}
</style></head><body>${idx.map(i => spec.pages[i] ? renderPageHtml(spec.pages[i], data, opts.rows ?? {}) : '').join('')}${renderAttachmentHtml(spec, opts.rows ?? {}, data.fileNo, idx)}</body></html>`;
}
