# 99 — Audit summary (Phase 1, read-only)

Date: 2026-12-10. Scope: `android-app/` (plus read-only server trace into parent repo for #10). Nothing outside `docs/audit/` was written. Baseline re-confirmed: typecheck 0 errors; test:all 208 tests / 207 pass / 1 fail (architecture-guard, welcome.tsx hardcoded CDN URL — fix already approved).

## Top findings by severity

1. **i18n is effectively broken for Pashto and bypassed by most screens.**
   - All 209 Pashto values in translations.ts are byte-identical placeholders of Dari (07).
   - 6 screens hard-code all strings (upload, services, cases detail, profile, appointments, payments) while ~192 ready-made translation keys sit unused (01, 05).
   - 8 inline copy objects compete with translations.ts; their Pashto is real but unreviewed, and two contain garbled strings (profile-edit.tsx:34, face-verify.tsx:35) (08).

2. **welcome.tsx needs the most work.** 25 hard-coded hex values, zero theme tokens, fully hard-coded copy, the CDN URL that fails CI, and a probable live bug: the root overlay renders at opacity 0 permanently (fade 0 → 0, welcome.tsx:29/43/53) (03, 09).

3. **Reduced motion is ignored everywhere.** No AccessibilityInfo usage; Flag wave loops unconditionally (09).

4. **Two competing design languages.** Navy brand tokens vs. an ad-hoc green palette in profile/appointments/payments; welcome/login bypass tokens almost entirely (03).

5. **Touch targets below 48dp in 7 spots** (32–44dp), mostly links/chips/pills (06).

6. **User-facing label bug:** home attention badges display raw English tone words ('warning'/'danger'/'success') as visible text (home.tsx:93) (06).

7. **RTL inconsistencies:** one `marginRight`, hard-coded `row-reverse` in home (always RTL, even in English), hard-coded `row` in cases docRow, asymmetric physical footer radii in welcome (02).

8. **face-complete server trace (finding, not conclusion):** the server independently re-verifies face evidence (template match + anti-spoof heuristics + stage-timing) and never sees or trusts the device biometric; tokens only on ACCEPT. The mobile app's biometric button can only succeed if evidence was submitted via another channel — flagged as a product question (10).

## Clean areas
- Logging: single __DEV__-gated debug, no PII/tokens, guard-enforced (04).
- API layer: centralized, contract-validated, cache cleared on session end, guard-enforced.
- Status badges never color-only; live regions on errors; tab structure guarded (5 tabs, no dead routes).

## Dead code to remove in the cleanup step
BrandedBanner.tsx, EmptyState.tsx (no importers); ServiceCard import in home.tsx; duplicate setNotice in payments.tsx:41; dead review/ok branch split in face-verify.tsx (out of edit scope — report only); ~192 unread translation keys pending screen migration (05).

## Suggested order of work (awaits your approval)
1. Welcome redesign (fixes the CI failure + opacity bug + worst token/string debt).
2. Language layer consolidation (migrate inline copies → translations.ts; wire hard-coded screens to existing keys; Pashto translation passes with native review).
3. Home + tab bar; 4. Cases detail; 5. Services; 6. Upload; 7. Profile (+language row polish) & messages; 8. Reduced-motion hook; 9. Token acms* additions + per-screen migration; 10. Final token remap/removal + review.

Stopping here per instructions. Waiting for approval before any code change.
