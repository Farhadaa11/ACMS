# Stage 38 — Android document upload metadata policy

- Added a reusable client-side metadata policy for uploaded document files.
- Allowlisted PDF, JPEG, and PNG MIME types with matching extensions.
- Enforced non-empty size, 5 MiB cap, filename length, path-separator, and control-character checks.
- Wired the policy into the mobile document upload service.
- Added focused Node tests for accepted files and invalid metadata.
- Reminder: server-side content inspection and validation remain mandatory.

Validation run: `node --test tests/*.test.cjs` — 106 tests passed.
