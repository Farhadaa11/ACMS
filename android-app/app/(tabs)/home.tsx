import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../../src/ui/Screen';
import { ApplicationRow } from '../../src/ui/ApplicationRow';
import { ErrorState } from '../../src/ui/ErrorState';
import { SkeletonList } from '../../src/ui/Skeleton';
import { ServiceCard } from '../../src/ui/ServiceCard';
import { StatusBadge } from '../../src/ui/StatusBadge';
import { SecureChip } from '../../src/ui/SecureChip';
import { color, radius, type, dir, rowDir, MIN_TOUCH, branding } from '../../src/ui/theme';
import { useAccount, useMyApplications } from '../../src/lib/state/queries';
import { summarizeApplications } from '../../src/lib/api/applicationsContract.mjs';
import { useLang } from '../../src/lib/i18n/LanguageProvider';
import type { TranslationKey } from '../../src/lib/i18n/translations';
import type { ToneName } from '../../src/ui/theme';
import { Emblem } from '../../src/components/branding';

type Icon = React.ComponentProps<typeof Ionicons>['name'];

const quick = [
  { labelKey: 'actionNewRequest', route: '/(tabs)/services', icon: 'document-text-outline' as Icon },
  { labelKey: 'actionTrack', route: '/(tabs)/cases', icon: 'search-outline' as Icon },
  { labelKey: 'actionAppointments', route: '/(tabs)/appointments', icon: 'calendar-outline' as Icon },
  { labelKey: 'actionPayments', route: '/(tabs)/payments', icon: 'card-outline' as Icon },
  { labelKey: 'actionProfile', route: '/(tabs)/profile', icon: 'person-outline' as Icon },
  { labelKey: 'actionProfileEdit', route: '/(tabs)/profile-edit', icon: 'create-outline' as Icon },
];

function maskIdentityNumber(value?: string) {
  const identity = value?.trim();
  if (!identity) return null;
  return identity.length > 4 ? `${'•'.repeat(identity.length - 4)}${identity.slice(-4)}` : '••••';
}

export default function Home() {
  const router = useRouter();
  const { t, rtl, lang } = useLang();
  const account = useAccount();
  const apps = useMyApplications(1, '', 5);
  const go = (route: string) => router.push(route as never);
  const name = account.data?.user?.fullName?.trim();
  const maskedIdentity = maskIdentityNumber(account.data?.profile?.identityDocumentNumber);
  const summary = apps.data ? summarizeApplications(apps.data.items) : null;
  const attention = summary ? [] as { text: string; icon: Icon; tone: string }[] : [];
  if (summary) {
    if (summary.needsCorrection > 0) attention.push({ text: `${summary.needsCorrection.toLocaleString('fa-IR')} ${t('statCorrection')}`, icon: 'alert-circle-outline', tone: 'warning' });
    if (summary.awaitingPayment > 0) attention.push({ text: `${summary.awaitingPayment.toLocaleString('fa-IR')} ${t('statPayment')}`, icon: 'card-outline', tone: 'danger' });
    if (summary.readyForPickup > 0) attention.push({ text: `${summary.readyForPickup.toLocaleString('fa-IR')} ${t('statPickup')}`, icon: 'checkmark-circle-outline', tone: 'success' });
  }
  const messages = (account.data?.messages ?? []).slice(0, 2);
  const refreshing = account.status === 'refreshing' || apps.status === 'refreshing';
  const offline = (account.offline || apps.offline) && (account.data || apps.data);
  const languageLabel = lang === 'en' ? 'English' : lang === 'pashto' ? 'پښتو' : 'دری';

  return <Screen title={name ? `${t('greetingHello')}، ${name}` : t('greetingGeneric')} subtitle={t('dashSubtitle')} refreshing={refreshing}
    onRefresh={() => { void account.refresh(); void apps.refresh(); }}>
    <View style={s.topActions}>
      <View style={s.headerEmblem}><Emblem size={branding.emblem.defaultSize} accessibilityLabel="نشان رسمی افغانستان" /></View>
      <View style={s.userIdentity}>
        <View style={s.avatar}><Ionicons name="person" size={22} color="#123f78" /></View>
        <View style={{ flex: 1 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={languageLabel} onPress={() => go('/(tabs)/profile')} hitSlop={8}>
            <Text style={s.langLabel}>{languageLabel}</Text>
          </Pressable>
          {name ? <Text style={s.userName}>{name}</Text> : null}
          {maskedIdentity ? <Text style={s.userId}>{maskedIdentity}</Text> : null}
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('tabNotifications')} onPress={() => go('/(tabs)/messages')} style={s.bell}>
        <Ionicons name="notifications-outline" size={23} color={color.brand} />
      </Pressable>
    </View>
    {offline ? <View style={s.offline} accessibilityRole="alert"><Ionicons name="cloud-offline-outline" size={16} color={color.warn} /><Text style={[s.offlineText, dir(rtl)]}>{t('offlineShowing')}</Text></View> : null}
    {account.status === 'error' && !account.data && account.error ? <ErrorState error={account.error} onRetry={() => void account.reload()} retryLabel={t('retry')} /> : null}

    <View style={s.statusCard}>
      <View style={s.statusLeft}>
        <Text style={s.statusTitle}>{t('statusOverview')}</Text>
        <View style={s.statusStats}>
          {(['statOpen', 'statCorrection', 'statPayment', 'statPickup']).map((k) => {
            const key = k as any;
            const val = summary ? (key === 'statOpen' ? summary.open : key === 'statCorrection' ? summary.needsCorrection : key === 'statPayment' ? summary.awaitingPayment : summary.readyForPickup) : 0;
            return <View key={k} style={s.stat} accessible accessibilityLabel={`${t(key)}: ${val}`}><Text style={s.statNum}>{val.toLocaleString('fa-IR')}</Text><Text style={s.statLabel}>{t(key)}</Text></View>;
          })}
        </View>
      </View>
      <SecureChip label={t('secure')} />
    </View>

    {attention.length ? <View style={s.attention} accessibilityRole="summary">
      {attention.map((a) => <View key={a.text} style={[s.attRow, rowDir(rtl)]}><Ionicons name={a.icon} size={20} color={color.brandDeep} /><View style={s.attFlex}><Text style={[s.attText, dir(rtl)]}>{a.text}</Text><StatusBadge label={a.tone} toneName={a.tone as ToneName} /></View></View>)}
    </View> : null}

    <View style={[s.sectionRow, rowDir(rtl)]}>
      <Text style={[s.section, dir(rtl)]}>{t('quickActions')}</Text>
      <Pressable accessibilityRole="link" onPress={() => go('/(tabs)/services')} hitSlop={12}><Text style={s.link}>{t('viewAll')}</Text></Pressable>
    </View>
    <View style={[s.grid, rowDir(rtl)]}>
      {quick.map((q) => <Pressable key={q.labelKey} accessibilityRole="button" accessibilityLabel={t(q.labelKey as TranslationKey)} onPress={() => go(q.route)} android_ripple={{ color: color.brandTint }} style={({ pressed }) => [s.tile, pressed && s.tilePressed]}>
        <View style={s.tileIcon}><Ionicons name={q.icon} size={22} color={color.brand} /></View>
        <Text style={[s.tileText, dir(rtl)]}>{t(q.labelKey as TranslationKey)}</Text>
      </Pressable>)}
    </View>

    <Pressable accessibilityRole="button" onPress={() => go('/(tabs)/services')} style={({ pressed }) => [s.servicesCard, pressed && s.tilePressed]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[s.servicesTitle, dir(rtl)]}>{t('servicesCardTitle')}</Text>
        <Text style={[s.servicesBody, dir(rtl)]}>{t('servicesCardBody')}</Text>
      </View>
      <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={20} color={color.brand} />
    </Pressable>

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

    {messages.length ? <>
      <View style={[s.sectionRow, rowDir(rtl)]}>
        <Text style={[s.section, dir(rtl)]}>{t('latestMessages')}</Text>
        <Pressable accessibilityRole="link" onPress={() => go('/(tabs)/messages')} hitSlop={12}><Text style={s.link}>{t('viewAll')}</Text></Pressable>
      </View>
      {messages.map((m) => <View key={m.id} style={s.msg}><Text style={[s.msgText, dir(rtl)]}>{m.body}</Text></View>)}
    </> : null}
  </Screen>;
}

const s = StyleSheet.create({
  topActions: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  headerEmblem: { marginRight: 8 },
  userIdentity: { flexDirection: 'row-reverse', alignItems: 'center', flex: 1, gap: 10 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: color.brandTint, borderWidth: 1, borderColor: color.line, alignItems: 'center', justifyContent: 'center' },
  langLabel: { color: color.brand, fontSize: 12, textAlign: 'right', fontWeight: '700' }, userName: { color: color.ink, fontSize: 15, fontWeight: '800', textAlign: 'right' }, userId: { color: color.inkMute, fontSize: 12, textAlign: 'right', fontVariant: ['tabular-nums'] },
  bell: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: color.surface },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: color.warnTint, padding: 10, borderRadius: radius.md }, offlineText: { ...type.small, color: color.warn, flex: 1 },
  statusCard: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 16, gap: 10, marginBottom: 10 },
  statusLeft: { flex: 1, gap: 6 },
  statusTitle: { ...type.heading, color: color.ink },
  statusStats: { gap: 8 },
  stat: { flex: 1, backgroundColor: color.surfaceAlt, borderRadius: radius.md, borderWidth: 1, borderColor: color.line, padding: 10, alignItems: 'center', gap: 4 },
  statNum: { ...type.title, color: color.brand }, statLabel: { ...type.caption, color: color.inkSoft, textAlign: 'center' },
  attention: { backgroundColor: color.brandTint, borderRadius: radius.lg, padding: 14, gap: 8 }, attRow: { alignItems: 'center', gap: 10 }, attFlex: { flex: 1 }, attText: { ...type.heading, color: color.brandDeep, flex: 1 },
  section: { ...type.heading, color: color.ink, marginTop: 8 }, sectionRow: { alignItems: 'center', justifyContent: 'space-between' }, link: { ...type.small, color: color.brand, fontWeight: '700', minHeight: 32, textAlignVertical: 'center' },
  grid: { flexWrap: 'wrap', gap: 8 },
  tile: { width: '28%', minHeight: MIN_TOUCH + 34, backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 8, alignItems: 'center', justifyContent: 'center', gap: 8 }, tilePressed: { backgroundColor: color.brandTint },
  tileIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: color.brandTint, alignItems: 'center', justifyContent: 'center' }, tileText: { ...type.caption, color: color.ink, textAlign: 'center' },
  servicesCard: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12, minHeight: MIN_TOUCH + 16, backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 16 },
  servicesTitle: { ...type.heading, color: color.brand }, servicesBody: { ...type.small, color: color.inkSoft },
  empty: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line, padding: 20, gap: 6 }, emptyTitle: { ...type.heading, color: color.ink }, emptyBody: { ...type.small, color: color.inkMute },
  msg: { backgroundColor: color.surface, borderRadius: radius.md, borderWidth: 1, borderColor: color.line, padding: 14 }, msgText: { ...type.small, color: color.inkSoft },
});
