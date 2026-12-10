import type { OcrProvider, OcrResult } from './ocr-foundation';

export interface OcrAdapterConfig { endpoint?: string; timeoutMs?: number; }

export class PaddleOcrAdapter implements OcrProvider {
  name = 'paddleocr';
  version = '3.x';
  private cfg: OcrAdapterConfig;
  constructor(cfg: OcrAdapterConfig = {}) { this.cfg = cfg; }
  async extract(): Promise<OcrResult> {
    throw new Error('PaddleOCR runtime unavailable in this environment');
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
