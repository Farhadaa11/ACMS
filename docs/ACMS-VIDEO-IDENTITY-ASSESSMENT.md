# ACMS Video Identity and OCR Assessment (Extended)

## A. Complete live video evidence
- Browser/mobile live capture only; no uploaded recordings.
- Dynamic spoken statement: name + service.
- Randomized liveness instructions.
- Preserve original complete video.
- Separate results: face match, liveness, speech content.
- Manual review for uncertain/failed cases.
- No voiceprint identification.

## B. Automatic OCR on document upload
- Trigger after upload; support JPEG/JPG/PNG/PDF (all pages).
- Languages: Dari/Persian, Pashto, English, Arabic (engine-dependent).
- Extract type, text, normalized values, confidence, page, location.
- Preserve original document.

## C. Field-by-field comparison
- Fields: full name, father's name, DOB, document number, passport number, expiry, etc.
- Discrepancy report: field, user value, OCR value, status, confidence, page/location.
- No silent correction; human review path.

## D. Workflow gates
- OCR after upload; document checks + video confirmation before invoice.
- Server-side enforcement.

## E. Security
- Preserve encryption, ClamAV fail-closed, RBAC, ownership, isolation, private storage, audit.
- Synthetic data only; no external providers without approval.

## Database changes requiring approval
- VideoIdentityConfirmation model
- OCR result and discrepancy report models

## Testing plan
- Synthetic video/doc tests; mismatch, low confidence, manual review, unauthorized access, invoice gate.

## Limitations
- Liveness/OCR engine capabilities unverified; thresholds require approved datasets.
