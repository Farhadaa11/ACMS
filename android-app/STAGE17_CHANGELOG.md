# Stage 17 — Secure local service-form drafts

- Added encrypted SecureStore-backed per-service draft persistence.
- Drafts are scoped by validated service ID; payload size is capped at 12 KiB.
- Values are limited to primitive types, safe field keys, 40 fields, and bounded text/numeric values.
- Restore checks schema-like payload shape and service ID; malformed or oversized drafts return null.
- Added UI controls to save, restore, and delete saved draft; no server submission was introduced.
- Added Node tests for round-trip, service mismatch, malformed/oversized payload, unsafe key, and object values.
