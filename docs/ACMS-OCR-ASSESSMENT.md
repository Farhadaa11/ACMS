# ACMS Intelligent Document Verification and OCR - Assessment Update

## Existing OCR
- lib/identity/ocr.ts uses external ACMS_OCR_URL (HTTPS) with bearer token.
- Supports identity fields and payment receipt extraction.
- No schema changes authorized.

## Proposed enhancements
- Document type classification + field comparison + quality checks.
- Structured verification report statuses.
- Server-side invoice gate.
- Synthetic test dataset required.

## Database changes requiring approval
- OCR result/discrepancy report models
- Document verification status fields

## Testing plan
- Synthetic docs only; mismatch/quality/OCR failure/manual review.

## Limitations
- OCR engine capabilities unverified; no 100% accuracy claim.
