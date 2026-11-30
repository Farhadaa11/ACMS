# Stage 16 — Schema allow-list and strict date validation

- Strictly validate calendar dates (reject normalized invalid dates such as 2026-02-30).
- Validate schema keys and detect duplicate field keys.
- Build draft payloads using an optional field-schema allow-list.
- Keep draft generation client-side only; submission is still disabled until mobile backend auth/submit contract is implemented.
- Reject non-integer, negative, or out-of-range numeric values in draft serialization.
- Expand local Node tests for dates, schema allow-listing, numeric validation, and unsafe keys.
