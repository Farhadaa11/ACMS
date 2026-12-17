import type { OcrProvider, OcrResult, OcrStatus } from './ocr-foundation';
import { processDocumentBytes } from './document-ocr';

export interface OcrAdapterConfig { endpoint?: string; timeoutMs?: number; }

/**
 * Real PaddleOCR adapter: delegates to the private OCR service pipeline
 * (ACMS_OCR_URL). When unconfigured it returns MANUAL_REVIEW (never throws,
 * never fabricates fields); runOcrWithRetry treats that as terminal.
 */
export class PaddleOcrAdapter implements OcrProvider {
  name = 'paddleocr';
  version = '3.8.0';
  private cfg: OcrAdapterConfig;
  constructor(cfg: OcrAdapterConfig = {}) { this.cfg = cfg; }
  async extract(bytes: Buffer, mime: string, documentType: string): Promise<OcrResult> {
    const out = await processDocumentBytes(bytes, mime, documentType);
    const status: OcrStatus = out.status === 'EXTRACTED' ? 'EXTRACTED' : out.status === 'ERROR' ? 'FAILED' : 'MANUAL_REVIEW';
    return {
      documentId: 'unknown',
      engine: this.name,
      engineVersion: out.engineVersion && out.engineVersion !== 'unknown' ? out.engineVersion : this.version,
      status,
      originalText: out.lines.map((l) => l.text).join('\n').slice(0, 20000),
      fields: out.fields.map((f) => ({
        name: f.name,
        value: f.value,
        normalized: f.normalized,
        confidence: f.confidence,
        page: 1,
      })),
      pages: 1,
      processedAt: new Date().toISOString(),
      retries: 0,
      error: out.status === 'ERROR' ? 'OCR_SERVICE_ERROR' : undefined,
    };
  }
}

export class DocTrAdapter implements OcrProvider {
  name = 'doctr';
  version = 'unspecified';
  private cfg: OcrAdapterConfig;
  constructor(cfg: OcrAdapterConfig = {}) { this.cfg = cfg; }
  async extract(): Promise<OcrResult> {
    throw new Error('docTR runtime unavailable in this environment');
  }
}
