import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '../../src/ui/Screen';
import { ErrorState } from '../../src/ui/ErrorState';
import { SkeletonList } from '../../src/ui/Skeleton';
import { color, radius, type, dir } from '../../src/ui/theme';
import { useCitizenMessages } from '../../src/lib/state/queries';
import { useLang } from '../../src/lib/i18n/LanguageProvider';

function formatDate(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fa-IR', { year: 'numeric', month: 'short', day: 'numeric' });
}
/** Mobile notification feed uses its own owner-scoped endpoint; unread state is not supported by the backend and is not invented. */
export default function Notifications() {
  const { t, rtl } = useLang();
  const router = useRouter();
  const messages = useCitizenMessages();
  const items = messages.data?.items ?? [];
  return <Screen title={t('tabNotifications')} subtitle="پیام‌های مرتبط با حساب و درخواست‌های شما" refreshing={messages.status === 'refreshing'} onRefresh={() => void messages.refresh()}>
    {messages.status === 'loading' ? <SkeletonList rows={3} /> : null}
    {messages.status === 'error' && messages.error ? <ErrorState error={messages.error} onRetry={() => void messages.reload()} retryLabel={t('retry')} /> : null}
    {messages.data && items.length === 0 ? <View style={s.card}><Text style={[s.h, dir(rtl)]}>{t('noMessages')}</Text></View> : null}
    {items.map((m) => <View key={m.id} style={s.card}>
      <Text style={[s.date, dir(rtl)]}>{formatDate(m.createdAt)}</Text>
      <Text style={[s.body, dir(rtl)]}>{m.body}</Text>
      {m.requestId ? <Pressable accessibilityRole="link" onPress={() => router.push(m.trackingCode ? { pathname: '/(tabs)/cases', params: { q: m.trackingCode } } as never : '/(tabs)/cases' as never)} hitSlop={8}><Text style={[s.link, dir(rtl)]}>{m.trackingCode ? 'مشاهده پرونده مرتبط' : 'مشاهده درخواست‌ها'}</Text></Pressable> : null}
    </View>)}
  </Screen>;
}
const s = StyleSheet.create({
  card: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 16, gap: 8 }, h: { ...type.heading, color: color.ink },
  date: { ...type.caption, color: color.inkMute }, body: { ...type.body, color: color.ink }, link: { ...type.small, color: color.brand, fontWeight: '700', minHeight: 32 },
});
