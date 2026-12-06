import React from 'react';
import { View, Text, StyleSheet, ViewProps } from 'react-native';
import { color, dir, radius, type } from './theme';
import { useLang } from '../lib/i18n/LanguageProvider';
type Props = ViewProps & { title?: string; subtitle?: string };
export function ACMSCard({ title, subtitle, children, style, ...props }: Props) {
  const { rtl } = useLang();
  return <View {...props} style={[s.card, style]}>
    {title ? <Text accessibilityRole="header" style={[s.title, dir(rtl)]}>{title}</Text> : null}
    {subtitle ? <Text style={[s.subtitle, dir(rtl)]}>{subtitle}</Text> : null}
    {children}
  </View>;
}
const s = StyleSheet.create({
  card: { backgroundColor: color.surface, borderColor: color.line, borderWidth: 1, borderRadius: radius.lg, padding: 16 },
  title: { ...type.heading, color: color.ink }, subtitle: { ...type.small, color: color.inkMute, marginTop: 6 },
});
