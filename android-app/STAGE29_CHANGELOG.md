# Stage 29 — Payment Response Contract

- Added an independent payment response contract module for config, invoice list, invoice fields, line items, and payment-start results.
- `getPaymentConfig`, `getInvoices`, and `startPayment` now validate unknown server payloads before returning them to the UI.
- Validates allowed payment modes and invoice statuses, nonnegative finite amounts, IRR currency, dates, duplicate invoice numbers, line item shape/count, bounded list sizes, and HTTPS gateway URLs without embedded credentials.
- Added 9 Node tests for valid and invalid payloads.


## Validation executed
- `node --test tests/*.test.cjs`: 63 tests passed, 0 failed.
- Expo/TypeScript build and device/backend integration have not been run; dependencies are not installed in this work directory.
