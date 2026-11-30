import React from 'react';
import { Pressable, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { color, radius, MIN_TOUCH } from './theme';
type Props = { label: string; onPress: () => void; disabled?: boolean; loading?: boolean; variant?: 'primary' | 'secondary' | 'danger' };
export function ACMSButton({ label, onPress, disabled = false, loading = false, variant = 'primary' }: Props) {
  const off = disabled || loading;
  const v = variants[variant];
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off, busy: loading }}
    onPress={onPress} disabled={off} android_ripple={{ color: 'rgba(255,255,255,0.18)' }}
    style={({ pressed }) => [s.button, v.box, off && s.disabled, pressed && !off && s.pressed]}>
    {loading ? <ActivityIndicator color={v.text.color} /> : <Text style={[s.label, v.text]}>{label}</Text>}
  </Pressable>;
}
const variants = {
  primary: { box: { backgroundColor: color.brand }, text: { color: color.onBrand } },
  secondary: { box: { backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.brand }, text: { color: color.brand } },
  danger: { box: { backgroundColor: color.danger }, text: { color: color.onBrand } },
};
const s = StyleSheet.create({
  button: { minHeight: MIN_TOUCH + 4, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  disabled: { opacity: 0.5 }, pressed: { opacity: 0.88 }, label: { fontSize: 16, fontWeight: '800' },
});
