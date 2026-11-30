# Stage 51 — Design system, auth client, session guard
- Added `src/ui/theme.ts` (tokens) and rebuilt Screen/Card/Button/EmptyState on it; 48dp touch targets, a11y roles/states, button variants.
- Redesigned login (3 languages, show/hide password, inline errors, no runtime forceRTL — it required an app restart and did not work). Added `android.supportsRtl`.
- Implemented `mobileLogin` / `refreshSession` / `mobileLogout` against MOBILE_AUTH_BACKEND_CONTRACT.md. Without the backend routes, login fails closed with a clear message.
- Added session guard for `/` and tabs; removed `app/preview.tsx` (it bypassed login).
- Tab bar reduced to 5; Payments and Messages moved to Home.
## Still required (backend)
`/api/mobile/auth/*` routes and Bearer support in `getSession()`. Not verified against a live server or a device.
- 401 → one refresh + retry (api/origin.ts split avoids import cycle); profile logout uses mobileLogout (server revoke).
- Added assets (icon/adaptive/splash), allowBackup=false, edge-to-edge, missing Expo peer deps (linking/constants/font/system-ui), .gitignore, screenshot protection on login.
- Uploads are image-only (JPEG/JFIF/PNG) and limited to 3 document kinds (Tazkira, Passport, Iran residence card); magic-byte check; upload screen with camera/gallery; authorizedFetch with refresh retry; DOCUMENT_UPLOAD_SERVER_CONTRACT.md.
- Mobile uploads now use the server's own categories (TAZKIRA/PASSPORT/AMAYESH); removed invented IDENTITY/documentKind. Server patch: acms-identity-upload-patch.
