# Stage 64.19 — Mobile Payment History + Citizen-safe Account DTO

## Implemented
- `/api/account` now returns only a narrow payment-history selection instead of raw Payment rows.
- The selected history includes payment id, request id, amount, reference, status, method, currency, verification timestamp, rejection reason, creation timestamp, request tracking code, and invoice number.
- Removed raw payment fields from the account response selection, including gateway identifiers, OCR data, bank trace data, and receipt document IDs.
- Mobile payment API adds a tolerant parser for payment history from the authenticated `/api/account` response.
- Payments screen shows the user's payment history, invoice and tracking references, amount, status, method, creation/verification dates, and rejection reason if rejected.
- History refreshes on screen entry, manual refresh, app foregrounding, and after manual receipt submission.

## Verification
- Source-level inspection confirms changes are present.
- Full Android/Next build and tests are intentionally not run yet; they are reserved for the end-of-integration validation.
