// Stage 48 — هستهٔ امضای متقاضی (ماوس/لمس/قلم). کلاینت «نقاط خط‌ها» را می‌فرستد؛ سرور خودش SVG امن می‌سازد (هیچ نشانه‌گذاری کاربر مستقیم درج نمی‌شود).
// امضا به یک درخواست و یک «اثرانگشت اطلاعات» وصل است؛ تغییر اطلاعات مهم بعد از امضا ⇒ امضا باطل و تأیید مجدد لازم است.
import { createHash } from 'node:crypto';

export const SIG_W = 400, SIG_H = 160;               // بوم منطقی
export const MAX_STROKES = 40, MAX_POINTS_PER_STROKE = 600, MAX_POINTS_TOTAL = 4000;
export const MIN_POINTS = 12;                         // کمتر از این «امضا» نیست (لمس تصادفی)
export const MIN_INK_SPAN = 0.12;                     // امضا باید دست‌کم ۱۲٪ عرض یا ارتفاع بوم را بپوشاند

export class SignatureError extends Error { constructor(public code: string, msg: string) { super(msg); } }
export type Pt = [number, number];
export type Strokes = Pt[][];
const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

export function validateStrokes(raw: unknown): Strokes {
  if (!Array.isArray(raw) || raw.length === 0) throw new SignatureError('EMPTY', 'امضا خالی است.');
  if (raw.length > MAX_STROKES) throw new SignatureError('TOO_MANY_STROKES', 'امضا بیش از حد پیچیده است.');
  let total = 0, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const out: Strokes = [];
  for (const s of raw) {
    if (!Array.isArray(s) || s.length === 0 || s.length > MAX_POINTS_PER_STROKE) throw new SignatureError('BAD_STROKE', 'امضا نامعتبر است.');
    const st: Pt[] = [];
    for (const p of s) {
      if (!Array.isArray(p) || p.length !== 2 || !fin(p[0]) || !fin(p[1])) throw new SignatureError('BAD_POINT', 'امضا نامعتبر است.');
      const x = Math.round(Math.min(SIG_W, Math.max(0, p[0])) * 10) / 10, y = Math.round(Math.min(SIG_H, Math.max(0, p[1])) * 10) / 10;
      st.push([x, y]); total++; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    out.push(st);
  }
  if (total > MAX_POINTS_TOTAL) throw new SignatureError('TOO_MANY_POINTS', 'امضا بیش از حد بزرگ است.');
  if (total < MIN_POINTS) throw new SignatureError('TOO_SHORT', 'امضا خیلی کوتاه است؛ دوباره امضا کنید.');
  if ((maxX - minX) / SIG_W < MIN_INK_SPAN && (maxY - minY) / SIG_H < MIN_INK_SPAN) throw new SignatureError('TOO_SMALL', 'امضا خیلی کوچک است؛ دوباره امضا کنید.');
  return out;
}

/** SVG امنِ تولید سرور: فقط path با اعداد؛ بدون متن، بدون ویژگی دلخواه. */
export function strokesToSvg(strokes: Strokes): string {
  const d = strokes.map(s => s.length === 1 ? `M${s[0][0]} ${s[0][1]}L${Math.round((s[0][0] + 0.1) * 10) / 10} ${s[0][1]}` : 'M' + s.map(p => `${p[0]} ${p[1]}`).join('L')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIG_W} ${SIG_H}" width="${SIG_W}" height="${SIG_H}"><path d="${d}" fill="none" stroke="#0b1f4d" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
export const svgToDataUri = (svg: string) => 'data:image/svg+xml;base64,' + Buffer.from(svg, 'utf8').toString('base64');
/** فقط SVG ساخته‌شده توسط خود سامانه (قالب بالا) به‌عنوان عکس فرم پذیرفته می‌شود. */
const SAFE_SVG = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 400 160" width="400" height="160"><path d="[ML0-9. \-]*" fill="none" stroke="#0b1f4d" stroke-width="2\.2" stroke-linecap="round" stroke-linejoin="round"\/><\/svg>$/;
export function safeSignatureDataUri(v: unknown): string | null {
  if (typeof v !== 'string' || !v.startsWith('data:image/svg+xml;base64,') || v.length > 120_000) return null;
  const b64 = v.slice('data:image/svg+xml;base64,'.length);
  if (!/^[A-Za-z0-9+/=]+$/.test(b64)) return null;
  const svg = Buffer.from(b64, 'base64').toString('utf8');
  return SAFE_SVG.test(svg) ? v : null;
}

/** اثرانگشت اطلاعات مهم درخواست (به‌جز کلیدهای رزرو «__»)؛ هر تغییری در آن امضا را باطل می‌کند. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(o).sort().map(k => [k, canonical(o[k])]));
  }
  return value;
}

export function formFingerprint(input: { requestId: string; serviceCode: string; applicantName: string; values: Record<string, unknown>; rows?: Record<string, unknown[]>; context?: Record<string, unknown>; photo?: unknown }): string {
  const vals: Record<string, string> = {};
  for (const k of Object.keys(input.values).sort()) if (!k.startsWith('__')) vals[k] = String(input.values[k] ?? '').trim();
  // context contains request/profile fields that are automatically printed but may not be present in service formData.
  const canon = JSON.stringify({ r: input.requestId, s: input.serviceCode, n: input.applicantName.trim(), v: vals, t: canonical(input.rows ?? {}), c: canonical(input.context ?? {}), p: canonical(input.photo ?? null) });
  return createHash('sha256').update(canon).digest('hex');
}

export type SignatureRecord = { requestId: string; signerUserId: string; svgDataUri: string; fingerprint: string; signedAt: string; confirmed: boolean };

/** ثبت امضا: فقط توسط خود مالک پرونده (signerUserId باید userId پرونده باشد) و فقط با تأیید صریح. */
export function buildSignatureRecord(i: { requestId: string; requestOwnerId: string | null; signerUserId: string; strokes: unknown; confirm: boolean; fingerprint: string; now?: Date }): SignatureRecord {
  if (!i.requestOwnerId || i.requestOwnerId !== i.signerUserId) throw new SignatureError('NOT_OWNER', 'فقط متقاضیِ همین پرونده می‌تواند امضا کند.');
  if (!i.confirm) throw new SignatureError('NOT_CONFIRMED', 'امضا بدون تأیید نهایی ثبت نمی‌شود.');
  const strokes = validateStrokes(i.strokes);
  return { requestId: i.requestId, signerUserId: i.signerUserId, svgDataUri: svgToDataUri(strokesToSvg(strokes)), fingerprint: i.fingerprint, signedAt: (i.now ?? new Date()).toISOString(), confirmed: true };
}

export type SignatureState = 'MISSING' | 'VALID' | 'STALE';
/** امضای پرونده دیگر یا امضای قدیمی (بعد از تغییر اطلاعات) معتبر نیست. */
export function signatureState(rec: SignatureRecord | null | undefined, ctx: { requestId: string; fingerprint: string }): SignatureState {
  if (!rec || !rec.confirmed || !safeSignatureDataUri(rec.svgDataUri)) return 'MISSING';
  if (rec.requestId !== ctx.requestId) return 'MISSING';
  return rec.fingerprint === ctx.fingerprint ? 'VALID' : 'STALE';
}
export function parseSignatureRecord(v: unknown): SignatureRecord | null {
  const o = v as SignatureRecord;
  if (!o || typeof o !== 'object' || typeof o.requestId !== 'string' || typeof o.signerUserId !== 'string' || typeof o.svgDataUri !== 'string' || typeof o.fingerprint !== 'string' || typeof o.signedAt !== 'string' || o.confirmed !== true) return null;
  return { requestId: o.requestId, signerUserId: o.signerUserId, svgDataUri: o.svgDataUri, fingerprint: o.fingerprint, signedAt: o.signedAt, confirmed: true };
}
