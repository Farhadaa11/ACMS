# ACMS Neon S3 Live Integration Test

Date: 2026-12-06
Environment: development only.

## Result: PASS

Operations:
- PUT: success (1311ms)
- HEAD: exists=true, size=42
- GET: success
- Integrity: exact match
- DELETE: success (283ms)
- HEAD after DELETE: exists=false

Test key: acms-integration-tests/<uuid>.txt (synthetic only)

Neon-specific observations:
- Path-style addressing required (forcePathStyle=true)
- Bucket 'uploads' private
- PUT/GET/HEAD/DELETE functional

Cleanup: test object deleted and confirmed absent.

Remaining unverified: multipart uploads, presigned URLs, metadata round-trip, retry behavior, real ClamAV pipeline, encryption end-to-end.

No secrets printed or committed.
