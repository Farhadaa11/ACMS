# 02 — Physical left/right style props & row-direction inconsistencies

Rule in force: keep per-language `dir()`/`rowDir()`; no `forceRTL`. Physical props are defects only where they break the reading direction.

## Physical left/right props
| Location | Prop | Note |
|---|---|---|
| app/(tabs)/home.tsx:138 | `marginRight: 8` (headerEmblem) | Only directional margin in screens; breaks the dir()/rowDir() pattern |
| src/components/branding/BrandedBanner.tsx:59–60 | `left: 16, right: 16` | Absolute positioning; component is unused (see 05) |
| app/welcome.tsx:138 | `borderTopLeftRadius: 48` vs `borderTopRightRadius: 22` | Asymmetric physical corners on the footer — mirrors incorrectly for RTL |
| app/login.tsx:131, app/password-recovery.tsx:30 | `borderTopLeftRadius`/`borderTopRightRadius` (symmetric, both radius.xl) | OK — symmetric |

## Hard-coded row direction (ignores language)
| Location | Code | Effect |
|---|---|---|
| app/(tabs)/home.tsx:137 | `topActions: flexDirection: 'row-reverse'` | Header always RTL, even in English |
| app/(tabs)/home.tsx:139 | `userIdentity: 'row-reverse'` | Same |
| app/(tabs)/home.tsx:155 | `servicesCard: 'row-reverse'` | Same |
| app/(tabs)/cases.tsx:126 | `docRow: flexDirection: 'row'` | Always LTR, even in Dari/Pashto |

## Existing correct patterns (do not regress)
- login.tsx:138 uses `paddingEnd: 52` / `end: 4` (only file using start/end props).
- home.tsx/cases.tsx/services.tsx otherwise use `rowDir(rtl)` / `dir(rtl)` per row; cases.tsx:46,61 switch row direction inline via rtl ternary.
- Mirrored icons handled correctly: back arrows `rtl ? 'arrow-forward' : 'arrow-back'` (services.tsx:83, cases.tsx:42); chevron `rtl ? 'chevron-back' : 'chevron-forward'` (home.tsx:112). Emblem/flag never mirrored.
