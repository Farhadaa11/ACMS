import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { color, radius, type } from './theme';
/** Step progress: bar + "step X of N" text (not colour-only). */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  const pct = Math.round(((current + 1) / steps.length) * 100);
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={`مرحله ${current + 1} از ${steps.length}: ${steps[current]}`} accessibilityValue={{ min: 0, max: 100, now: pct }}>
    <View style={s.track}><View style={[s.fill, { width: `${pct}%` }]} /></View>
    <Text style={s.label}>مرحله {(current + 1).toLocaleString('fa-IR')} از {steps.length.toLocaleString('fa-IR')} · {steps[current]}</Text>
  </View>;
}
const s = StyleSheet.create({ track: { height: 6, borderRadius: radius.pill, backgroundColor: color.line, overflow: 'hidden' }, fill: { height: 6, backgroundColor: color.brand }, label: { ...type.caption, color: color.inkSoft, marginTop: 6 } });
