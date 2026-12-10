# 06 — Accessibility gaps

## Reduced motion (cross-ref 09)
- No `AccessibilityInfo` reference anywhere in app/ or src/. All three animation sites ignore the system reduce-motion setting: Flag wave loop (src/components/branding/Flag.tsx:22–38), index.tsx fade (19), welcome.tsx fade (43).

## Touch targets below 48dp (`MIN_TOUCH`)
| Location | Control | Height |
|---|---|---|
| app/(tabs)/home.tsx:151 | 'viewAll' links ×3 (minHeight 32; hitSlop 12 helps but visual target stays 32) | 32 |
| app/(tabs)/messages.tsx:36 | message link | 32 |
| app/(tabs)/services.tsx:146 | audience chips | 36 |
| app/(tabs)/services.tsx:153 | select options | 40 |
| app/login.tsx:134 | language segment items | 40 |
| app/(tabs)/profile.tsx:62 | language pills | 40 |
| app/welcome.tsx:136 | mute/skip controls | 44 |

## Labels & roles
- app/login.tsx:112 — password show/hide toggle `accessibilityLabel` is English-only ('Hide password'/'Show password') in a Dari-first UI.
- src/components/branding/Emblem.tsx:11 — default label 'نشان رسمی افغانستان' is Dari on every screen regardless of language (every screen passes this or the default).
- src/ui/Skeleton.tsx — loading label Dari-only; src/ui/Stepper.tsx — 'مرحله X از N' Dari-only; src/ui/ErrorState.tsx — default retry label Dari-only.
- app/(tabs)/appointments.tsx:77,81 — selectable slots/bookings use `accessibilityRole="button"` + `accessibilityState.selected`; role `radio` would announce selection correctly.
- app/login.tsx:93 — language switcher uses role `tab`/`tablist`; acceptable, but no `accessibilityLabel` on segments beyond the visible text (fine).
- Good: StatusBadge never relies on color alone (text label always present); Stepper exposes progressbar role + value; error regions use `accessibilityLiveRegion="polite"` (login 115, cases 56, services 112, upload 66).

## User-facing bug found while auditing
- app/(tabs)/home.tsx:93 — attention rows render `<StatusBadge label={a.tone} …/>`: the visible badge text is the raw English tone word ('warning', 'danger', 'success'), not a localized status label.

## Font scale 200% (not device-verified — risk list only)
- Fixed-width tiles: home.tsx:153 `width: '28%'` with `type.caption` labels — likely clipping at large font scale.
- Fixed-height rows: inputs (MIN_TOUCH+4), stat boxes (home.tsx:148), login segment (134).
- welcome.tsx:109 fixed banner height 188 with overlay text; verse card fixed paddings.
- Single-line truncation risk: tracking codes with `fontVariant tabular-nums` are fine; long Dari service titles in ServiceCard rows have no `numberOfLines` audit — unverified.
- Verification requires a real device/emulator with fontScale=2.0; flagged as open item for final review.
