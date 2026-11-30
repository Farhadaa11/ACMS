import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { color, radius, type, dir, rowDir, MIN_TOUCH } from './theme';
import { StatusBadge } from './StatusBadge';
import { statusTone, paymentTone, NEXT_ACTION_FA, type ApplicationItem } from '../lib/api/applicationsContract.mjs';

/** One application summary. Status text comes from the server (statusFa); tone is derived and neutral for unknown values. */
export function ApplicationRow({ item, rtl = true, onPress }: { item: ApplicationItem; rtl?: boolean; onPress?: () => void }) {
  const next = NEXT_ACTION_FA[item.nextAction];
  return <Pressable accessibilityRole="button" accessibilityLabel={`${item.service}. ${item.statusFa}. ${item.trackingCode}`} onPress={onPress} disabled={!onPress}
    android_ripple={{ color: color.brandTint }} style={({ pressed }) => [s.card, pressed && s.pressed]}>
    <View style={[s.top, rowDir(rtl)]}>
      <View style={s.main}><Text style={[s.title, dir(rtl)]} numberOfLines={2}>{item.service}</Text><Text style={[s.code, dir(false)]}>{item.trackingCode}</Text></View>
      {onPress ? <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={18} color={color.inkMute} /> : null}
    </View>
    <View style={[s.badges, rowDir(rtl)]}><StatusBadge label={item.statusFa} toneName={statusTone(item.status)} /><StatusBadge label={item.paymentFa} toneName={paymentTone(item.paymentStatus)} /></View>
    {next ? <Text style={[s.next, dir(rtl)]}>اقدام بعدی: {next}</Text> : null}
  </Pressable>;
}
const s = StyleSheet.create({
  card: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 16, gap: 10, minHeight: MIN_TOUCH },
  pressed: { backgroundColor: color.surfaceAlt }, top: { alignItems: 'center', gap: 12 }, main: { flex: 1, gap: 2 },
  title: { ...type.heading, color: color.ink }, code: { ...type.caption, color: color.inkMute, letterSpacing: 0.5 },
  badges: { gap: 8, flexWrap: 'wrap' }, next: { ...type.small, color: color.inkSoft },
});
