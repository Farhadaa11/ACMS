import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { color, radius, type } from './theme';
import { ACMSButton } from './ACMSButton';
import type { NormalizedApiError } from '../lib/api/errorModel.mjs';
/** Category-aware error card. Shows only the normalized, user-safe message; request id (if any) helps support. */
export function ErrorState({ error, onRetry, retryLabel = 'تلاش دوباره' }: { error: NormalizedApiError; onRetry?: () => void; retryLabel?: string }) {
  const offline = error.category === 'NETWORK_ERROR';
  return <View style={s.box} accessibilityRole="alert">
    <Ionicons name={offline ? 'cloud-offline-outline' : 'alert-circle-outline'} size={28} color={offline ? color.inkMute : color.danger} />
    <Text style={s.msg}>{error.message}</Text>
    {error.requestId ? <Text style={s.ref}>کد پیگیری خطا: {error.requestId}</Text> : null}
    {onRetry && error.category !== 'AUTHENTICATION_ERROR' ? <ACMSButton label={retryLabel} onPress={onRetry} variant="secondary" /> : null}
  </View>;
}
const s = StyleSheet.create({
  box: { backgroundColor: color.surface, borderColor: color.line, borderWidth: 1, borderRadius: radius.lg, padding: 20, alignItems: 'center', gap: 12 },
  msg: { ...type.body, color: color.ink, textAlign: 'center' }, ref: { ...type.caption, color: color.inkMute },
});
