/** Shared ACMS Mobile tokens for the Dari-first navy, white, and pale-blue design. */
export const color = {
  brand: '#0B2A6B', brandDeep: '#071D4E', brandTint: '#EAF0FB',
  lapis: '#0B2A6B', lapisTint: '#EAF0FB',
  gold: '#c9a24a',
  ink: '#101828', inkSoft: '#34435C', inkMute: '#667085',
  bg: '#F2F6FC', surface: '#FFFFFF', surfaceAlt: '#F8FAFE', line: '#D8E2F0',
  danger: '#b3261e', dangerTint: '#fbeae8', warn: '#8a5a00', warnTint: '#fff4de',
  success: '#0b6b45', successTint: '#e6f1ea',
  onBrand: '#ffffff',
  focusRing: '#C9A24A',
  placeholder: '#9CA6B7',
} as const;
/** Status badge tones (text on tint ≥ 4.5:1). Unknown status uses `neutral`, never `success`. */
export const tone = {
  success: { fg: color.success, bg: color.successTint }, danger: { fg: color.danger, bg: color.dangerTint },
  warning: { fg: color.warn, bg: color.warnTint }, info: { fg: color.lapis, bg: color.lapisTint },
  neutral: { fg: color.inkSoft, bg: '#EEF1F5' },
} as const;
export type ToneName = keyof typeof tone;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 } as const;
export const type = {
  display: { fontSize: 26, lineHeight: 38, fontWeight: '800' as const },
  title: { fontSize: 20, lineHeight: 29, fontWeight: '800' as const },
  heading: { fontSize: 16, lineHeight: 25, fontWeight: '700' as const },
  body: { fontSize: 15, lineHeight: 25, fontWeight: '400' as const },
  small: { fontSize: 13, lineHeight: 21, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 18, fontWeight: '600' as const },
} as const;
/** Elevation: one subtle level for floating surfaces; cards are flat with a hairline border. */
export const elevation = { none: {}, raised: { elevation: 2, shadowColor: '#0B2A6B', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } } } as const;
export const MIN_TOUCH = 48; // Android a11y minimum touch target (dp)
/** Text direction follows content language, not device layout direction. */
export const dir = (rtl: boolean) => ({ textAlign: rtl ? 'right' as const : 'left' as const, writingDirection: rtl ? 'rtl' as const : 'ltr' as const });
/** Row direction for RTL content; use for icon+text rows so the leading icon sits at the reading start. */
export const rowDir = (rtl: boolean) => ({ flexDirection: rtl ? 'row-reverse' as const : 'row' as const });

/** Branding asset tokens — dimensions and aspect ratios for official assets. */
export const branding = {
  emblem: { defaultSize: 64, loginSize: 100, welcomeSize: 96 },
  flag: { defaultWidth: 116, defaultHeight: 58, welcomeWidth: 160, welcomeHeight: 80, aspectRatio: 116 / 58 },
  banner: { defaultHeight: 142, welcomeHeight: 188 },
} as const;

/** Input field tokens for consistent forms. */
export const input = {
  height: MIN_TOUCH + 4,
  borderWidth: 1,
  borderColor: color.line,
  borderRadius: radius.md,
  backgroundColor: color.surface,
  paddingHorizontal: 14,
  color: color.ink,
  fontSize: 16,
} as const;

/** Focus ring for accessibility (keyboard / screen reader). */
export const focusRing = {
  borderWidth: 2,
  borderColor: color.focusRing,
  borderRadius: radius.md,
} as const;
