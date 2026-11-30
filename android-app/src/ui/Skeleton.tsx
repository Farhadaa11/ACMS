import React from 'react';
import { View, StyleSheet } from 'react-native';
import { color, radius } from './theme';
/** Static placeholder blocks (no animation → no perf cost, respects reduced-motion by design). */
export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return <View accessibilityLabel="در حال بارگذاری" accessibilityRole="progressbar" style={{ gap: 10 }}>
    {Array.from({ length: rows }, (_, i) => <View key={i} style={s.row}><View style={s.l1} /><View style={s.l2} /></View>)}
  </View>;
}
const s = StyleSheet.create({
  row: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 16, gap: 10 },
  l1: { height: 14, width: '55%', borderRadius: 7, backgroundColor: color.line }, l2: { height: 12, width: '80%', borderRadius: 6, backgroundColor: color.brandTint },
});
