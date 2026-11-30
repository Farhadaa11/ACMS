import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../../src/ui/Screen';
import { ApplicationRow } from '../../src/ui/ApplicationRow';
import { ErrorState } from '../../src/ui/ErrorState';
import { SkeletonList } from '../../src/ui/Skeleton';
import { color, radius, type, dir, rowDir, MIN_TOUCH } from '../../src/ui/theme';
import { useAccount, useMyApplications } from '../../src/lib/state/queries';
import { summarizeApplications } from '../../src/lib/api/applicationsContract.mjs';
import { useLang } from '../../src/lib/i18n/LanguageProvider';
import type { TranslationKey } from '../../src/lib/i18n/translations';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
const quick: { key: TranslationKey; route: string; icon: Icon }[] = [
  { key: 'actionServices', route: '/(tabs)/services', icon: 'grid-outline' },
  { key: 'actionTrack', route: '/(tabs)/cases', icon: 'search-outline' },
  { key: 'actionAppointments', route: '/(tabs)/appointments', icon: 'calendar-outline' },
  { key: 'actionPayments', route: '/(tabs)/payments', icon: 'card-outline' },
];

export default function Home() {
  const router = useRouter();
  const { t, rtl } = useLang();
  const account = useAccount();
  const apps = useMyApplications(1, '', 5);
  const go = (route: string) => router.push(route as never);
  const name = account.data?.user?.fullName?.trim();
  const summary = apps.data ? summarizeApplications(apps.data.items) : null;
  const attention = summary ? [
    summary.needsCorrection > 0 && { text: `${summary.needsCorrection.toLocaleString('fa-IR')} ${t('statCorrection')}`, icon: 'alert-circle-outline' as Icon },
    summary.awaitingPayment > 0 && { text: `${summary.awaitingPayment.toLocaleString('fa-IR')} ${t('statPayment')}`, icon: 'card-outline' as Icon },
    summary.readyForPickup > 0 && { text: `${summary.readyForPickup.toLocaleString('fa-IR')} ${t('statPickup')}`, icon: 'checkmark-circle-outline' as Icon },
  ].filter(Boolean) as { text: string; icon: Icon }[] : [];
  const messages = (account.data?.messages ?? []).slice(0, 2);
  const refreshing = account.status === 'refreshing' || apps.status === 'refreshing';
  const offline = (account.offline || apps.offline) && (account.data || apps.data);

  return <Screen title={name ? `${t('greetingHello')}، ${name}` : t('greetingGeneric')} subtitle={t('dashSubtitle')} refreshing={refreshing}
    onRefresh={() => { void account.refresh(); void apps.refresh(); }}>
    {offline ? <View style={s.offline} accessibilityRole="alert"><Ionicons name="cloud-offline-outline" size={16} color={color.warn} /><Text style={[s.offlineText, dir(rtl)]}>{t('offlineShowing')}</Text></View> : null}

    {attention.length ? <View style={s.attention} accessibilityRole="summary">
      {attention.map((a) => <View key={a.text} style={[s.attRow, rowDir(rtl)]}><Ionicons name={a.icon} size={20} color={color.brandDeep} /><Text style={[s.attText, dir(rtl)]}>{a.text}</Text></View>)}
    </View> : null}

    <Text style={[s.section, dir(rtl)]}>{t('quickActions')}</Text>
    <View style={[s.grid, rowDir(rtl)]}>
      {quick.map((q) => <Pressable key={q.route} accessibilityRole="button" accessibilityLabel={t(q.key)} onPress={() => go(q.route)} android_ripple={{ color: color.brandTint }} style={({ pressed }) => [s.tile, pressed && s.tilePressed]}>
        <View style={s.tileIcon}><Ionicons name={q.icon} size={22} color={color.brand} /></View>
        <Text style={s.tileText} numberOfLines={2}>{t(q.key)}</Text>
      </Pressable>)}
    </View>

    <View style={[s.sectionRow, rowDir(rtl)]}>
      <Text style={[s.section, dir(rtl)]}>{t('myApplications')}</Text>
      <Pressable accessibilityRole="link" onPress={() => go('/(tabs)/cases')} hitSlop={12}><Text style={s.link}>{t('viewAll')}</Text></Pressable>
    </View>
    {apps.status === 'loading' ? <SkeletonList rows={2} /> : null}
    {apps.status === 'error' && apps.error ? <ErrorState error={apps.error} onRetry={() => void apps.reload()} retryLabel={t('retry')} /> : null}
    {apps.status === 'empty' ? <View style={s.empty}><Text style={[s.emptyTitle, dir(rtl)]}>{t('noApplications')}</Text><Text style={[s.emptyBody, dir(rtl)]}>{t('noApplicationsHint')}</Text></View> : null}
    {apps.data && apps.data.items.length ? <View style={{ gap: 10 }}>
      {apps.data.items.slice(0, 3).map((it) => <ApplicationRow key={it.id} item={it} rtl={rtl} onPress={() => router.push({ pathname: '/(tabs)/cases', params: { q: it.trackingCode } } as never)} />)}
    </View> : null}

    {summary && apps.data && apps.data.items.length ? <>
      <Text style={[s.section, dir(rtl)]}>{t('statusOverview')}</Text>
      <View style={[s.stats, rowDir(rtl)]}>
        {([['statOpen', summary.open], ['statCorrection', summary.needsCorrection], ['statPayment', summary.awaitingPayment], ['statPickup', summary.readyForPickup]] as [TranslationKey, number][]).map(([k, n]) =>
          <View key={k} style={s.stat} accessible accessibilityLabel={`${t(k)}: ${n}`}><Text style={s.statNum}>{n.toLocaleString('fa-IR')}</Text><Text style={s.statLabel} numberOfLines={2}>{t(k)}</Text></View>)}
      </View>
    </> : null}

    {messages.length ? <>
      <View style={[s.sectionRow, rowDir(rtl)]}>
        <Text style={[s.section, dir(rtl)]}>{t('latestMessages')}</Text>
        <Pressable accessibilityRole="link" onPress={() => go('/(tabs)/messages')} hitSlop={12}><Text style={s.link}>{t('viewAll')}</Text></Pressable>
      </View>
      {messages.map((m) => <View key={m.id} style={s.msg}><Text style={[s.msgText, dir(rtl)]} numberOfLines={3}>{m.body}</Text></View>)}
    </> : null}
  </Screen>;
}
const s = StyleSheet.create({
  offline: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: color.warnTint, padding: 10, borderRadius: radius.md }, offlineText: { ...type.small, color: color.warn, flex: 1 },
  attention: { backgroundColor: color.brandTint, borderRadius: radius.lg, padding: 14, gap: 8 }, attRow: { alignItems: 'center', gap: 10 }, attText: { ...type.heading, color: color.brandDeep, flex: 1 },
  section: { ...type.heading, color: color.ink, marginTop: 8 }, sectionRow: { alignItems: 'center', justifyContent: 'space-between' }, link: { ...type.small, color: color.brand, fontWeight: '700', minHeight: 32, textAlignVertical: 'center' },
  grid: { flexWrap: 'wrap', gap: 10 },
  tile: { width: '48%', minHeight: MIN_TOUCH + 44, backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 14, gap: 10 }, tilePressed: { backgroundColor: color.brandTint },
  tileIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: color.brandTint, alignItems: 'center', justifyContent: 'center' }, tileText: { ...type.heading, color: color.ink },
  stats: { gap: 8 }, stat: { flex: 1, backgroundColor: color.surface, borderRadius: radius.md, borderWidth: 1, borderColor: color.line, padding: 10, alignItems: 'center', gap: 4 },
  statNum: { ...type.title, color: color.brand }, statLabel: { ...type.caption, color: color.inkSoft, textAlign: 'center' },
  empty: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 20, gap: 6 }, emptyTitle: { ...type.heading, color: color.ink }, emptyBody: { ...type.small, color: color.inkMute },
  msg: { backgroundColor: color.surface, borderRadius: radius.md, borderWidth: 1, borderColor: color.line, padding: 14 }, msgText: { ...type.small, color: color.inkSoft },
});
