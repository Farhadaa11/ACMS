import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { color } from '../src/ui/theme';
export default function Index() {
  const [target, setTarget] = useState<'/welcome' | '/login' | '/(tabs)/home' | null>(null);
  useEffect(() => { let on = true; (async () => {
    try { if (await SecureStore.getItemAsync('acms_intro_seen')) { const token = await SecureStore.getItemAsync('acms.mobile.access.v1'); if (on) setTarget(token ? '/(tabs)/home' : '/login'); }
    else if (on) setTarget('/welcome');
    } catch { if (on) setTarget('/welcome'); }
  })(); return () => { on = false; }; }, []);
  if (!target) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: color.bg }}><ActivityIndicator color={color.brand} /></View>;
  return <Redirect href={target} />;
}
