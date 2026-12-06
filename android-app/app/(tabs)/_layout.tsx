import React, { useEffect, useState } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { hasStoredSession } from '../../src/lib/auth/mobileAuth';
import { color } from '../../src/ui/theme';
import { useLang } from '../../src/lib/i18n/LanguageProvider';
type Icon = React.ComponentProps<typeof Ionicons>['name'];
const icon = (name: Icon, focused: Icon) => ({ color: c, size, focused: f }: { color: string; size: number; focused: boolean }) => <Ionicons name={f ? focused : name} color={c} size={size} />;
export default function TabsLayout() {
  const router = useRouter();
  const { t } = useLang();
  const [ok, setOk] = useState(false);
  // Route guard: no stored session, no tabs. (Server still enforces authorization on every call.)
  useEffect(() => { hasStoredSession().then(v => (v ? setOk(true) : router.replace('/login'))); }, [router]);
  if (!ok) return null;
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: '#123f78', tabBarInactiveTintColor: '#7d8792',
    tabBarStyle: { height: 72, paddingTop: 8, paddingBottom: 12, backgroundColor: '#ffffff', borderTopColor: '#e8edf3', borderTopWidth: 1, elevation: 12, shadowColor: '#7d8792', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: -3 } }, tabBarLabelStyle: { fontSize: 11, fontWeight: '700' } }}>
    <Tabs.Screen name="home" options={{ title: t('tabHome'), tabBarIcon: icon('home-outline', 'home') }} />
    <Tabs.Screen name="services" options={{ title: t('tabServices'), tabBarIcon: icon('grid-outline', 'grid') }} />
    <Tabs.Screen name="cases" options={{ title: t('tabApplications'), tabBarIcon: icon('folder-open-outline', 'folder-open') }} />
    <Tabs.Screen name="messages" options={{ title: t('tabNotifications'), tabBarIcon: icon('notifications-outline', 'notifications') }} />
    <Tabs.Screen name="profile" options={{ title: t('tabProfile'), tabBarIcon: icon('person-outline', 'person') }} />
    {/* Secondary destinations: reachable from Home quick actions, kept out of the bar (max 5 tabs per Material guidance). */}
    <Tabs.Screen name="appointments" options={{ href: null }} />
    <Tabs.Screen name="payments" options={{ href: null }} />
    <Tabs.Screen name="profile-edit" options={{ href: null }} />
    <Tabs.Screen name="information" options={{ href: null }} />
  </Tabs>;
}
