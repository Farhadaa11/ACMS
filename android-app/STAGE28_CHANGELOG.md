# Stage 28 — Document response contract validation

- Replaced shallow response checks with strict runtime parsing for documents and checklists.
- Validates IDs, names, MIME allowlist, 5 MiB size ceiling, version, status, optional date, metadata, duplicate IDs/codes, and list limits.
- `fetchDocuments` now returns normalized validated data rather than raw JSON.
- Added isolated Node tests for valid, malformed, oversized, duplicate, invalid status/MIME/date and list limits.
- This stage validates response payloads only; server upload interoperability/device runtime remains unverified.
