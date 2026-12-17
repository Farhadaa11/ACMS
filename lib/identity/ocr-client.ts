/**
 * Client for the private ACMS PaddleOCR service (ocr-service/).
 * Fail-closed: no endpoint configured -> UNCONFIGURED (callers fall back to
 * manual review); unreachable/timeout/bad payload -> UNAVAILABLE/BAD_RESPONSE.
 * Document bytes are sent only to ACMS_OCR_URL; in production the endpoint
 * must be HTTPS unless the operator explicitly opts into a private-network
 * HTTP endpoint with ACMS_OCR_ALLOW_HTTP=1 (documented risk, compose-only).
 */
export interface OcrLine {
  text: string;
  confidence: number;
  bbox: { x: number; y: number; w: number; h: number } | null;
}
export interface OcrQuality {
  cropped: boolean;
  deskewDeg: number;
  blurScore: number;
  brightness: number;
  width: number;
  height: number;
}
export interface OcrServiceResult {
  status: 'OK' | 'LOW_QUALITY';
  lines: OcrLine[];
  enhanced?: Buffer;
  quality?: OcrQuality;
  engine: string;
  engineVersion: string;
  ocrLang: string;
  processingMs: number;
}
export class OcrServiceError extends Error {
  readonly kind: 'UNCONFIGURED' | 'UNAVAILABLE' | 'BAD_RESPONSE';
  constructor(kind: OcrServiceError['kind'], message?: string) {
    super(message || kind);
    this.kind = kind;
  }
}

const MAX_RESPONSE_CHARS = 12 * 1024 * 1024;
const MAX_ENHANCED_BYTES = 8 * 1024 * 1024;

export function ocrTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.ACMS_OCR_TIMEOUT_MS);
  if (!Number.isFinite(n)) return 60_000;
  return Math.min(150_000, Math.max(5_000, Math.floor(n)));
}

/** Validates ACMS_OCR_URL: HTTPS always allowed; HTTP only outside production
 *  or with the explicit ACMS_OCR_ALLOW_HTTP=1 private-network opt-in. */
export function ocrEndpoint(env: NodeJS.ProcessEnv = process.env): URL | null {
  const endpoint = (env.ACMS_OCR_URL || '').trim();
  if (!endpoint) return null;
  try {
    const url = new URL(endpoint);
    if (url.username || url.password) return null;
    if (url.protocol === 'https:') return url;
    if (url.protocol === 'http:' && (env.NODE_ENV !== 'production' || env.ACMS_OCR_ALLOW_HTTP === '1')) return url;
    return null;
  } catch {
    return null;
  }
}

export function ocrConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return ocrEndpoint(env) !== null;
}

export type OcrLangHint = 'en' | 'arabic' | 'auto';
export function langHintFor(documentType: string): OcrLangHint {
  const t = (documentType || '').toUpperCase();
  if (t.includes('TAZKIRA') || t.includes('AMAYESH') || t.includes('ASYLUM')) return 'arabic';
  if (t === 'PASSPORT' || t === 'PAYMENT_RECEIPT') return 'en';
  return 'auto';
}

function parseLines(raw: unknown): OcrLine[] {
  if (!Array.isArray(raw)) throw new OcrServiceError('BAD_RESPONSE', 'lines is not an array');
  const lines: OcrLine[] = [];
  for (const item of raw.slice(0, 400)) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const text = typeof o.text === 'string' ? o.text : '';
    const conf = typeof o.confidence === 'number' && Number.isFinite(o.confidence) ? Math.min(1, Math.max(0, o.confidence)) : 0;
    let bbox: OcrLine['bbox'] = null;
    const b = o.bbox as Record<string, unknown> | null;
    if (b && typeof b === 'object') {
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0);
      bbox = { x: num(b.x), y: num(b.y), w: num(b.w), h: num(b.h) };
    }
    if (text.length) lines.push({ text: text.slice(0, 500), confidence: conf, bbox });
  }
  return lines;
}

export async function callOcrService(
  bytes: Buffer,
  mime: string,
  documentType: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<OcrServiceResult> {
  const url = ocrEndpoint(env);
  if (!url) throw new OcrServiceError('UNCONFIGURED', 'ACMS_OCR_URL is not configured');
  if (!/^image\//.test(mime || '')) throw new OcrServiceError('BAD_RESPONSE', 'OCR supports image uploads only');
  const token = (env.ACMS_OCR_TOKEN || '').trim();
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'content-type': mime,
        'x-document-type': String(documentType || 'OTHER').slice(0, 40),
        'x-ocr-lang': langHintFor(documentType),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: new Uint8Array(bytes),
      signal: AbortSignal.timeout(ocrTimeoutMs(env)),
      cache: 'no-store',
    });
  } catch {
    throw new OcrServiceError('UNAVAILABLE', 'OCR service unreachable or timed out');
  }
  if (!response.ok) throw new OcrServiceError('UNAVAILABLE', `OCR service HTTP ${response.status}`);
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > MAX_RESPONSE_CHARS) throw new OcrServiceError('BAD_RESPONSE', 'OCR response too large');
  const text = await response.text().catch(() => { throw new OcrServiceError('UNAVAILABLE', 'OCR response unreadable'); });
  if (text.length > MAX_RESPONSE_CHARS) throw new OcrServiceError('BAD_RESPONSE', 'OCR response too large');
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new OcrServiceError('BAD_RESPONSE', 'OCR response is not JSON');
  }
  const lines = parseLines(raw.lines);
  let enhanced: Buffer | undefined;
  const b64 = raw.enhancedPngBase64;
  if (typeof b64 === 'string' && b64.length > 0 && b64.length <= MAX_ENHANCED_BYTES * 1.4) {
    try {
      const buf = Buffer.from(b64, 'base64');
      if (buf.length > 0 && buf.length <= MAX_ENHANCED_BYTES) enhanced = buf;
    } catch { enhanced = undefined; }
  }
  const q = (raw.quality && typeof raw.quality === 'object') ? raw.quality as Record<string, unknown> : undefined;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    status: raw.status === 'LOW_QUALITY' ? 'LOW_QUALITY' : 'OK',
    lines,
    enhanced,
    quality: q ? {
      cropped: q.cropped === true,
      deskewDeg: num(q.deskewDeg),
      blurScore: num(q.blurScore),
      brightness: num(q.brightness),
      width: num(q.width),
      height: num(q.height),
    } : undefined,
    engine: typeof raw.engine === 'string' && raw.engine ? raw.engine.slice(0, 40) : 'paddleocr',
    engineVersion: typeof raw.engineVersion === 'string' && raw.engineVersion ? raw.engineVersion.slice(0, 40) : 'unknown',
    ocrLang: typeof raw.ocrLang === 'string' && raw.ocrLang ? raw.ocrLang.slice(0, 20) : langHintFor(documentType),
    processingMs: num(raw.processingMs),
  };
}
