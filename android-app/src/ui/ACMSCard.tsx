import React from 'react';
import { View, Text, StyleSheet, ViewProps } from 'react-native';
import { color, radius, type } from './theme';
type Props = ViewProps & { title?: string; subtitle?: string };
export function ACMSCard({ title, subtitle, children, style, ...props }: Props) {
  return <View {...props} style={[s.card, style]}>
    {title ? <Text accessibilityRole="header" style={s.title}>{title}</Text> : null}
    {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
    {children}
  </View>;
}
const s = StyleSheet.create({
  card: { backgroundColor: color.surface, borderColor: color.line, borderWidth: 1, borderRadius: radius.lg, padding: 18 },
  title: { ...type.heading, color: color.ink }, subtitle: { ...type.small, color: color.inkMute, marginTop: 6 },
});
