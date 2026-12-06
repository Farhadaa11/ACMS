import React from 'react';
import { Text, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { color, radius, type } from './theme';

export function SecureChip({ label }: { label: string }) {
  return (
    <View style={s.chip} accessibilityLabel={label}>
      <Ionicons name="lock-closed" size={14} color={color.brand} />
      <Text style={s.text}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  chip: { minHeight: 32, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: color.line, borderRadius: radius.pill, backgroundColor: color.brandTint, paddingHorizontal: 10 },
  text: { ...type.caption, color: color.brand },
});
