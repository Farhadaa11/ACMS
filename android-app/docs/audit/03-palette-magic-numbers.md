# 03 — Hard-coded colors & magic numbers (vs theme tokens)

`src/ui/theme.ts` is the token source (`color`, `tone`, `space`, `radius`, `type`, `elevation`, `MIN_TOUCH`, `input`, `focusRing`, `branding`). These usages bypass it.

## Hard-coded hex colors (counts from grep, then verified)
| File | Count | Notable values |
|---|---|---|
| app/welcome.tsx | 25 | '#F2F6FC', '#0B2A6B', '#D8E2F0', '#101828', '#34435C', '#667085', '#d6b46a', '#fff'… — entire screen is token-free despite near-identical tokens existing |
| app/(tabs)/profile.tsx | 3 (+styles) | '#52645a', '#e8f2ec', '#dfe7e2', '#4b5d54', '#d8e6dd' — **green palette**, diverges from navy brand |
| app/(tabs)/appointments.tsx | 2 (+styles) | GREEN='#0b6b45' (line 10), '#dce6e0', '#fbfdfc', '#14251c', '#53645b', '#e8f4ed', '#e5ece8', '#52645a', '#b42318' — green palette |
| app/(tabs)/payments.tsx | 1 (+styles) | same green family: '#52645a', '#14251c', '#dce6e0', '#fbfdfc', '#e5ece8', '#b42318', '#697b72', '#f7faf8' |
| app/login.tsx | 2 | '#0b2f5c' root bg (token is color.brand #0B2A6B), '#f1f5fb', '#dbe7f5' |
| app/index.tsx | 2 | '#fff', '#dbe7f5' |
| app/(tabs)/_layout.tsx | 2 | tab bar '#123f78', '#7d8792', '#e8edf3' |
| app/password-recovery.tsx | 2 | success '#15803d'/'#166534'/'#ecfdf5' instead of tone.success; '#fff', '#d8e6ff' |
| src/components/branding/BrandedBanner.tsx | 2 | (component unused) |
| src/components/branding/Flag.tsx | 1 | '#fff' container |
| src/components/branding/OfficialHeader.tsx | 1 | — |
| app/(tabs)/home.tsx | 1 | avatar icon '#123f78' |

## Magic numbers with existing tokens
- Spacing literals throughout (padding 14/16/24, gap 10/12) instead of `space.*` — nearly every screen.
- `minHeight: 40` (login segItem 134, services option 153, profile pills 62), `minHeight: 36` (services chip 146), `minHeight: 44` (welcome control 136), `minHeight: 32` (home/messages links) — below `MIN_TOUCH` (48), cross-ref 06.
- Radius literals: profile.tsx 18/999, appointments.tsx 14/10, payments.tsx 12/10, welcome.tsx 24/18/14/12/10/48/22 — tokens exist in `radius`.
- Type literals: fontSize/lineHeight literals in welcome.tsx, profile.tsx, appointments.tsx, payments.tsx instead of `type.*`.
- profile.tsx:17 `const GREEN = color.brand` alias; appointments.tsx:10 `const GREEN = '#0b6b45'`; payments.tsx:11 `const GREEN = color.success` — three different "brand" greens.

## Design-language split
Navy brand (`color.brand`) is used by welcome/login/home/services/cases; a separate green palette is used by profile/appointments/payments. Unifying is a restyle decision, flagged here as inventory.
