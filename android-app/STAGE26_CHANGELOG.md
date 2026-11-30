# Stage 26 — Case Progress Contract Validation

- Cross-checked the mobile progress response against the existing backend `/api/requests/progress` route shape (trackingCode, serviceTitle, status, paymentStatus, missingDocs, canProceedToPayment, pdfs).
- Extracted response validation to a pure module for testability.
- Validates bounded strings, optional field types, and list sizes.
- Rejects malformed/unsafe document links including external, protocol-relative, traversal, and repeated encoded traversal.
- Added tests for valid response, malformed response, types, oversized arrays, unsafe document hrefs, and safe relative paths.
- Added `test:cases` and `test:all` scripts.

## Validation
- Node test suite: 36/36 passed (8 API error, 9 path security, 6 case progress contract, 13 service-form validation).
- Expo/Android build and backend live integration are not run in this stage.
