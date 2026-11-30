# ACMS Android — UI/UX Redesign

## Design system (`src/ui/theme.ts`)
- **Colour tokens:** brand green `#0b6b45` / deep `#07492f` / tint `#e6f1ea`; lapis `#1f4e79` (info); gold reserved; ink/inkSoft/inkMute text; surface/surfaceAlt/line; danger, warn, success. Status tones (`success|danger|warning|info|neutral`) pair text on tint at ≥4.5:1. Unknown status = neutral.
- **Typography:** display 26, title 20, heading 16, body 15, small 13, caption 12 (line heights 18–36).
- **Spacing** 4/8/12/16/24/32 · **Radius** 10/14/20/28/pill · **Elevation:** flat cards with hairline border; one `raised` level for floating surfaces. No gradients.
- **Touch target** ≥48 dp. **Icons:** Ionicons outline for idle, filled for the focused tab; directional icons swap by language (`chevron-back` in RTL).

## Components
`ACMSButton` (primary/secondary/danger), `ACMSCard`, `Screen` (pull-to-refresh), `StatusBadge` (label text always present), `ApplicationRow`, `ErrorState` (category-aware, retry), `SkeletonList` (static, no animation), `Stepper` (bar + "step X of N" text), `EmptyState`.

## Navigation
Five bottom tabs: **Home, Services, Applications, Messages, Account**. Payments and Appointments are secondary routes reached from Home quick actions (kept registered, hidden from the bar). Tabs are session-guarded (`hasStoredSession`); logout returns to `/login`. A static test verifies every registered tab has a screen and every screen is registered.

## Screens
- **Home (rebuilt):** greeting from account name; attention banner (only if real counts > 0); quick actions; up to 3 current applications; status overview from real rows; latest 2 messages; offline banner; pull-to-refresh. No fake counters.
- **Services (rebuilt):** search (Persian/Arabic letter-variant tolerant), audience filter (the only real classification field — no invented categories), detail with fee, days, requirements; stepped form (≤4 fields/step), inline validation per step, review step, local secure draft save/restore. **Final submission is intentionally not offered** (no verified mobile submit API); the review screen says so and never claims submission.
- **Applications (rebuilt):** owner-scoped list, tracking-code search, detail with progress, document checklist/status badges, upload entry.
- **Messages (rebuilt):** real account messages; no read/unread (backend has none).
- **Account:** real account info, language switch (Dari/Pashto/English, persisted), biometric lock test, session, logout.
- **Document upload:** logic unchanged (picker, quality hints, magic-byte check); now invalidates caches on success and shows normalized errors.
- **Not yet restyled:** Payments, Appointments, Login, Upload visuals still use the earlier styling with local colour constants. Functionally unchanged.

## RTL
Per-screen `textAlign`/`writingDirection` and `row-reverse` rows from the selected language; numbers/codes/dates in `fa-IR` digits with LTR alignment for tracking codes and number/date inputs; directional chevrons/arrows swap. **Not verified on a device/emulator** (no Android toolchain here).

## Accessibility
Roles and labels on buttons/radios/links/progress, `accessibilityLiveRegion` for notices, alerts for errors, status never colour-only, ≥48 dp targets, static skeletons (no motion). Contrast pairs chosen ≥4.5:1 (computed by design, not measured on device). TalkBack not tested.
