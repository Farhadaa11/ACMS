# Document upload — server contract (Stage 51, corrected)

The mobile app uploads **only photos (JPEG/PNG, ≤ 5 MB)** of three identity documents, using the server's existing `Document.category` values:

| App choice | `category` |
|---|---|
| Afghan e-Tazkira | `TAZKIRA` |
| Afghan passport data page | `PASSPORT` |
| Iranian temporary-residence card | `AMAYESH` |

`POST /api/documents` (multipart): `requestId`, `category`, `file`. No new fields are needed.

The app can check type, size, extension and magic bytes. It cannot know what a photo shows, so the server must (see `acms-identity-upload-patch/`):
1. Reject non-JPEG/PNG for these categories by magic bytes (not name or Content-Type).
2. Re-encode the image (strip EXIF/GPS, polyglots) and cap pixel size.
3. Classify content vs. category; on clear mismatch return `422 DOCUMENT_KIND_MISMATCH`; when unsure keep status `PENDING` for staff review — never auto-approve.
4. Keep antivirus, encrypted storage, rate limits, ownership checks and audit.
Other categories (PHOTO, SIGNED_FORM, PAYMENT_RECEIPT, …) are outside this rule; the mobile app does not upload them yet.
