import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../../src/ui/Screen';
import { ACMSButton } from '../../src/ui/ACMSButton';
import { ACMSCard } from '../../src/ui/ACMSCard';
import { useLang } from '../../src/lib/i18n/LanguageProvider';
import { color, dir, rowDir, type, branding } from '../../src/ui/theme';
import { Emblem } from '../../src/components/branding';

export default function Information() {
  const router = useRouter();
  const { t, rtl } = useLang();

  return <Screen title={t('actionUseful')} subtitle={t('infoSubtitle')}>
    <View style={styles.infoHeader}><Emblem size={branding.emblem.defaultSize} accessibilityLabel="نشان رسمی افغانستان" /></View>
    <ACMSCard title={t('infoServicesTitle')} subtitle={t('infoServicesBody')}>
      <ACMSButton label={t('actionServices')} onPress={() => router.push('/(tabs)/services')} />
    </ACMSCard>
    <ACMSCard title={t('infoTrackTitle')} subtitle={t('infoTrackBody')}>
      <ACMSButton label={t('actionTrack')} variant="secondary" onPress={() => router.push('/(tabs)/cases')} />
    </ACMSCard>
    <ACMSCard title={t('infoMessagesTitle')} subtitle={t('infoMessagesBody')}>
      <ACMSButton label={t('tabNotifications')} variant="secondary" onPress={() => router.push('/(tabs)/messages')} />
    </ACMSCard>
    <View style={[styles.note, rowDir(rtl)]}>
      <Ionicons name="information-circle-outline" size={20} color={color.brand} />
      <Text style={[styles.noteText, dir(rtl)]}>{t('infoSubtitle')}</Text>
    </View>
  </Screen>;
}

const styles = StyleSheet.create({
  note: { alignItems: 'center', gap: 8, padding: 14, borderRadius: 14, backgroundColor: color.brandTint },
  noteText: { ...type.small, color: color.brandDeep, flex: 1 },
  infoHeader: { alignItems: 'center', marginTop: 8 },
});
