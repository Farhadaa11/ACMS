# Stage 23 — API Path Guard

- Extracted API path validation into a shared helper so it can be unit-tested without Expo runtime.
- Rejects absolute/protocol-relative paths, backslashes, traversal segments, encoded separators, malformed encodings, and residual percent escapes that could enable downstream double-decoding.
- `apiRequest` now uses the shared guard.
- Added focused Node tests for safe and unsafe path cases.
