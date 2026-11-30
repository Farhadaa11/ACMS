/** Single source of truth for ACMS Mobile design tokens. Brand green + Badakhshan lapis; no decorative gradients. */
export const color = {
  brand: '#0b6b45', brandDeep: '#07492f', brandTint: '#e6f1ea',
  lapis: '#1f4e79', lapisTint: '#e6eef6',
  gold: '#c9a24a',
  ink: '#0f1c15', inkSoft: '#4b5d54', inkMute: '#5f7068',
  bg: '#f3f6f4', surface: '#ffffff', surfaceAlt: '#f8faf9', line: '#dfe7e2',
  danger: '#b3261e', dangerTint: '#fbeae8', warn: '#8a5a00', warnTint: '#fff4de',
  success: '#0b6b45', successTint: '#e6f1ea',
  onBrand: '#ffffff',
} as const;
/** Status badge tones (text on tint ≥ 4.5:1). Unknown status uses `neutral`, never `success`. */
export const tone = {
  success: { fg: color.brandDeep, bg: color.successTint }, danger: { fg: color.danger, bg: color.dangerTint },
  warning: { fg: color.warn, bg: color.warnTint }, info: { fg: color.lapis, bg: color.lapisTint },
  neutral: { fg: color.inkSoft, bg: '#eceff0' },
} as const;
export type ToneName = keyof typeof tone;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const type = {
  display: { fontSize: 26, lineHeight: 36, fontWeight: '800' as const },
  title: { fontSize: 20, lineHeight: 28, fontWeight: '800' as const },
  heading: { fontSize: 16, lineHeight: 24, fontWeight: '700' as const },
  body: { fontSize: 15, lineHeight: 24, fontWeight: '400' as const },
  small: { fontSize: 13, lineHeight: 20, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 18, fontWeight: '600' as const },
} as const;
/** Elevation: one subtle level for floating surfaces; cards are flat with a hairline border. */
export const elevation = { none: {}, raised: { elevation: 2, shadowColor: '#0f1c15', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } } } as const;
export const MIN_TOUCH = 48; // Android a11y minimum touch target (dp)
/** Text direction follows content language, not device layout direction. */
export const dir = (rtl: boolean) => ({ textAlign: rtl ? 'right' as const : 'left' as const, writingDirection: rtl ? 'rtl' as const : 'ltr' as const });
/** Row direction for RTL content; use for icon+text rows so the leading icon sits at the reading start. */
export const rowDir = (rtl: boolean) => ({ flexDirection: rtl ? 'row-reverse' as const : 'row' as const });
