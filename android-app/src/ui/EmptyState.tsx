import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { color, radius, type } from './theme';
export function EmptyState({ title, body }: { title: string; body: string }) {
  return <View style={s.box} accessible accessibilityLabel={`${title}. ${body}`}>
    <View style={s.icon}><Ionicons name="document-text-outline" size={26} color={color.brand} /></View>
    <Text style={s.title}>{title}</Text><Text style={s.body}>{body}</Text>
  </View>;
}
const s = StyleSheet.create({
  box: { backgroundColor: color.surface, borderColor: color.line, borderWidth: 1, borderRadius: radius.lg, padding: 24, alignItems: 'center' },
  icon: { width: 56, height: 56, borderRadius: radius.lg, backgroundColor: color.brandTint, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { ...type.heading, color: color.ink, textAlign: 'center' }, body: { ...type.small, color: color.inkMute, textAlign: 'center', marginTop: 8 },
});
