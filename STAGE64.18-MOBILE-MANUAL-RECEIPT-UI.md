# ACMS Stage 64.18 — Mobile Manual Receipt UI + Payment Refresh

## Implemented
- Android payment API module now fetches `/api/pay/manual` public bank instructions.
- Added multipart receipt submission to `/api/pay/manual` using authenticated `authorizedFetch` (no automatic retry for uploads).
- Client validates tracking code, receipt reference, bank name and file selection before sending.
- Payment screen shows manual-payment instructions and account details when enabled by server.
- Citizen can choose an image receipt, enter bank trace/reference, bank name and optional note, and submit for finance review.
- Receipt submission does not mark payment as paid; UI explicitly says finance approval is pending.
- Manual receipt button is offered only for the latest issued invoice (backend receipt route works with the latest issued invoice).
- Payment screen refreshes invoice status on foreground/app resume for the current tracking code and shows server invoice state (paid or pending approval).

## Existing backend relied on
- `GET /api/pay/manual` for public bank details/instructions.
- `POST /api/pay/manual` for ownership checks, document checklist checks, receipt file scanning, OCR comparisons, duplicate trace protection, atomic invoice/payment reservation and audit records.
- `GET /api/invoices?trackingCode=...` for server-authoritative invoice status.

## Verification
- TypeScript/TSX syntax transpilation check passed for the two edited files using globally installed TypeScript.
- Full typecheck, app build, dependency install, runtime and backend tests were not run (deferred for final QA; environment dependency/network constraints).
