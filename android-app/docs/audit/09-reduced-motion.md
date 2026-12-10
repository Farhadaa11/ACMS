# 09 — Animations that ignore reduced motion

`AccessibilityInfo.isReduceMotionEnabled()` is not referenced anywhere in app/ or src/.

| Site | Animation | Reduce-motion behavior today |
|---|---|---|
| src/components/branding/Flag.tsx:22–38 | Infinite loop: two Animated.Values → rotateY ±10°, skewX ±5°, translateY ±3, scaleX 0.96–1.04 (native driver) | Runs whenever `animated` prop is true (welcome.tsx:66, index.tsx:38). No system-setting check |
| app/index.tsx:19 | 600ms fade-in of splash content | Always runs |
| app/welcome.tsx:29,43,53 | Overlay Animated.Value `fade` initialized to **0** (29) and `start()` animates it `toValue: 0` (43); the overlay wraps **all** screen content with `{ opacity: fade }` (53) | **Functional bug, not just motion:** initial 0 → target 0 means the entire welcome content renders at opacity 0 permanently. Likely intended as a curtain fade (initial 1 → 0) or fade-in (0 → 1). Report only — not fixed in this phase |

Good: `src/ui/Skeleton.tsx` is static by design (comment: "no animation → respects reduced-motion").

Suggestion for the restyle phase (not applied): a shared `useReducedMotion()` hook (AccessibilityInfo + change listener) consumed by Flag and the two fades; Flag renders static when enabled.
