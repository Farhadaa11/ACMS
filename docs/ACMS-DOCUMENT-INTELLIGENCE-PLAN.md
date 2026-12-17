# ACMS Document Intelligence (PaddleOCR) — Integration Plan

Status: LOCAL DEVELOPMENT ONLY. No VPS changes. Backups: `acms-backups/20261214-025408` (18 files).

## 1. Existing architecture (Phase A findings)

- **Upload pipeline** (`lib/upload-guard.ts` `prepareUpload`, `lib/docs.ts`): type/size
  validation, ClamAV scan status, AES-256-GCM encrypted storage (`saveEncrypted`/
  `readDecrypted`, 32-hex names), SHA-256 dedupe per owner.
- **Identity documents** (citizen): `ApplicantIdentityDocument` (`extractedData` JSON,
  `ocrStatus`), routes `app/api/account/identity-docs` + `[id]`, staff queue
  `app/api/admin/identity-docs` + `components/super/IdentityDocsPanel.tsx`,
  citizen UI `components/OwnDocumentsPanel.tsx`. Family equivalents exist
  (`FamilyIdentityDocument` with `numberMatch/nameMatch/...` booleans).
- **Consular-request documents**: `Document` rows (versioned, `category`, `scan`),
  `app/api/documents` POST (doc-type check via `lib/document-verification.ts`,
  service `ACMS_DOCREC_URL`), staff review `PATCH /api/documents/[id]`
  (case.review / finance.approve, FINANCE only PAYMENT_RECEIPT per D-02).
  **No OCR fields on `Document` today.**
- **OCR today**: optional external service. `lib/identity/ocr.ts`
  (`extractIdentityText`, `extractPaymentReceiptText`) POSTs raw bytes to
  `ACMS_OCR_URL` (Bearer `ACMS_OCR_TOKEN`, HTTPS-only in production, 20s timeout,
  64KB cap, fail → `MANUAL_REQUIRED`/`ERROR`). Already called inline from
  identity-docs POST, family-docs POST, and `app/api/pay/manual`.
  `lib/identity/ocr-foundation.ts` defines `OcrProvider/OcrResult/runOcrWithRetry`;
  `lib/identity/ocr-adapters.ts` `PaddleOcrAdapter` is a **throwing stub**.
- **Passport MRZ**: complete ICAO TD3 parser with check digits
  (`lib/identity/mrz.ts`, `parseTd3`, `expiryStatus`).
- **Payments**: `Payment` already carries `receiptOcrStatus`, four match booleans,
  `receiptOcrData`, and `bankTraceNumber @unique` (duplicate protection);
  `lib/payment-receipt-ocr-core.ts` `compareReceiptOcr` normalizes/compares
  date/amount/trace/bank. Manual receipts stay `PENDING_APPROVAL` — OCR never
  marks paid. FINANCE sees receipts only (D-02).
- **Cross-checks today**: ad-hoc `norm()` string equality in identity/family
  routes (name/father/number/birthdate booleans). No confidence, no explanations.

## 2. Integration design (no duplicate systems)

1. **Python OCR service** (`ocr-service/`, new): PaddleOCR 3.8.0 + paddlepaddle
   3.3.1 (CPU), OpenCV enhancement (contour crop/perspective, deskew, illumination
   normalization, CLAHE, upscale). Stdlib HTTP server, Bearer-token auth, binds
   loopback/container network only, never logs document content.
   Contract `POST /v1/ocr` (raw image bytes, `x-document-type`, `x-ocr-lang`) →
   `{lines[{text,confidence,bbox}], enhancedPngBase64, quality, engine}`.
2. **TS OCR client** (`lib/identity/ocr-client.ts`): same endpoint validation as
   `ocr.ts` (HTTPS in production; explicit `ACMS_OCR_ALLOW_HTTP=1` opt-in for
   private compose networks), timeouts, size caps, fail-closed statuses.
3. **Structured extraction** (`lib/identity/ocr-extract.ts`, pure/testable):
   digit/text normalization (FA/AR digits → EN), passport fields via MRZ +
   visual labels, e-tazkira/paper-tazkira labeled fields, receipt fields,
   document classification scoring, per-field confidence + thresholds
   (`ACMS_OCR_MIN_CONFIDENCE`, `ACMS_OCR_CRITICAL_CONFIDENCE`).
   `lib/identity/ocr.ts` public API is preserved (reimplemented on the new
   pipeline); `PaddleOcrAdapter` becomes real.
4. **Cross-document compare** (`lib/identity/document-compare.ts`, pure):
   MATCH/MISMATCH/LOW_CONFIDENCE/MISSING/EXPIRED/MANUAL_REVIEW_REQUIRED with
   fa explanations + recommendations. Identity/family routes derive their
   existing booleans from it (contract preserved) and store comparisons.
5. **Payment reconciliation**: label from existing booleans + duplicate-trace
   pre-check (`Payment.bankTraceNumber @unique` remains backstop). OCR alone
   can never produce VERIFIED — best case `PENDING_BANK_CONFIRMATION` until
   FINANCE approves (existing flow). No invented bank API.
6. **Storage**: additive Prisma fields only (`Document.ocrStatus/ocrData` sealed
   via `lib/field-crypto`, `enhancedStoredName`, `ocrEngine`, `ocrProcessedAt`;
   identity/family gain enhanced/engine/processedAt). Enhanced derivative is a
   separate encrypted blob linked to the same record; original untouched.
   Forward-only PG migration; sqlite-source schema synced.
7. **UI**: citizen comparison/readability messages in `OwnDocumentsPanel`;
   staff OCR details (fields+confidence+comparisons, original vs enhanced)
   in `IdentityDocsPanel` and `GET/POST /api/documents/[id]/ocr`
   (existing `load()` access control: owner or scoped staff; FINANCE never
   sees identity OCR per D-02). Staff corrections recorded via existing
   reviewNote flow — OCR text itself is never editable into a verified state.

## 3. Known constraints

- CPU-only locally (no GPU); Ubuntu 26.04 target must pin compatible wheels.
- PaddleOCR Arabic-script model ≠ Dari/Pashto guarantee: Pashto-specific
  letters and handwriting are expected weak → `MANUAL_REVIEW_REQUIRED`.
- Inline OCR in upload POSTs stays (existing contract) with hard timeout and
  fail-closed fallback; a background queue/worker remains future work.
- `extractedData` on identity/family docs remains plaintext JSON (pre-existing);
  new `Document.ocrData` is sealed. Hardening identity `extractedData` is a
  remaining task, not done silently here.
