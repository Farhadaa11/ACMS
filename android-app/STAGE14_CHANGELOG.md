# Stage 14 — Case ID and document path guard consolidation

- Reused the shared safe identifier validator in case-progress requests instead of maintaining a duplicate regex.
- Document URL decoding errors now fail closed with a localized invalid-path error.
- Encoded slash/backslash is explicitly rejected in document paths.
- Upload metadata rejects dot-only and whitespace-padded filenames.
- These guards are client-side defense-in-depth; backend authorization and validation remain mandatory.
