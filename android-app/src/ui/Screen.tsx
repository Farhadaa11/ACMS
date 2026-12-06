import React from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, dir, type, input, focusRing } from './theme';
import { useLang } from '../lib/i18n/LanguageProvider';
type Props = { title: string; subtitle?: string; children: React.ReactNode; refreshing?: boolean; onRefresh?: () => void };
export function Screen({ title, subtitle, children, refreshing = false, onRefresh }: Props) {
  const { rtl } = useLang();
  return <SafeAreaView style={s.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[color.brand]} /> : undefined}>
      <View style={s.head}>
        <Text accessibilityRole="header" style={[s.title, dir(rtl)]}>{title}</Text>
        {subtitle ? <Text style={[s.subtitle, dir(rtl)]}>{subtitle}</Text> : null}
      </View>
      {children}
    </ScrollView>
  </SafeAreaView>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.bg }, content: { padding: 18, paddingBottom: 40, gap: 12 }, head: { marginBottom: 10 },
  title: { ...type.title, color: color.ink }, subtitle: { ...type.small, color: color.inkMute, marginTop: 4 },
});
