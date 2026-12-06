import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { tone, radius, type, type ToneName, focusRing } from './theme';
/** Status pill. Colour is never the only signal: the label always carries the status text. */
export function StatusBadge({ label, toneName = 'neutral' }: { label: string; toneName?: ToneName }) {
  const t = tone[toneName];
  return <View accessible accessibilityLabel={label} style={[s.pill, { backgroundColor: t.bg }]}><Text style={[s.text, { color: t.fg }]}>{label}</Text></View>;
}
const s = StyleSheet.create({ pill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill }, text: { ...type.caption } });
