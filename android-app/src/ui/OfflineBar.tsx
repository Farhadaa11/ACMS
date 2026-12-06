import React from 'react';
import { Text, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { color, dir, radius, type } from './theme';
import { useLang } from '../lib/i18n/LanguageProvider';

export function OfflineBar() {
  const { rtl, lang } = useLang();
  const label = lang === 'en' ? 'Offline. Showing saved data.' : lang === 'pashto' ? 'آفلاین؛ د خوندي شوي معلومات ښودل کېږي.' : 'آفلاین؛ آخرین داده‌های ذخیره‌شده نمایش داده می‌شود.';
  return (
    <View style={s.bar} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={18} color={color.inkSoft} />
      <Text style={[s.text, dir(rtl)]}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, backgroundColor: color.warnTint, borderColor: color.warn, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 12 },
  text: { ...type.small, color: color.ink, flex: 1 },
});
