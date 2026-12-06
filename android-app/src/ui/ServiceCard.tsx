import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { color, radius, type, dir, rowDir, MIN_TOUCH, branding } from './theme';

type ServiceCardProps = {
  title: string;
  subtitle?: string;
  iconName: React.ComponentProps<typeof Ionicons>['name'];
  fee?: number | string;
  days?: number;
  onPress: () => void;
  disabled?: boolean;
};

export function ServiceCard({ title, subtitle, iconName, fee, days, onPress, disabled }: ServiceCardProps) {
  const off = disabled;
  const meta = typeof fee === 'number' || fee || days ? (
    <View style={s.meta}>
      {typeof fee === 'number' ? <Text style={s.metaValue}>{fee.toLocaleString('fa-IR')}</Text> : null}
      {days ? <Text style={s.metaValue}>{days.toLocaleString('fa-IR')} روز</Text> : null}
    </View>
  ) : null;
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} disabled={off}
    android_ripple={{ color: color.brandTint }}
    style={({ pressed }) => [s.card, off && s.disabled, pressed && !off && s.pressed]}>
    <View style={s.iconWrap}><Ionicons name={iconName} size={22} color={color.brand} /></View>
    <View style={s.body}><Text style={[s.title, { textAlign: 'right' }]} numberOfLines={2}>{title}</Text>{subtitle ? <Text style={[s.subtitle, { textAlign: 'right' }]} numberOfLines={2}>{subtitle}</Text> : null}</View>
    {meta}
    <Ionicons name="chevron-forward" size={18} color={color.inkMute} />
  </Pressable>;
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 16, minHeight: MIN_TOUCH + 16 },
  disabled: { opacity: 0.5, borderColor: color.line },
  pressed: { backgroundColor: color.brandTint },
  iconWrap: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: color.brandTint, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
  title: { ...type.heading, color: color.ink },
  subtitle: { ...type.small, color: color.inkSoft },
  meta: { alignItems: 'center', gap: 4 },
  metaValue: { ...type.caption, color: color.brand, fontWeight: '700' },
});
