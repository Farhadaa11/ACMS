import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet, Animated, Easing } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { Emblem } from '../src/components/branding';
import { Flag } from '../src/components/branding';
import { color, branding } from '../src/ui/theme';

export default function Index() {
  const [target, setTarget] = useState<'/welcome' | '/(tabs)/home' | '/login' | null>(null);
  const fade = React.useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let on = true;
    (async () => {
      try {
        const introSeen = await SecureStore.getItemAsync('acms_intro_seen');
        const token = await SecureStore.getItemAsync('acms.mobile.access.v1');
        Animated.timing(fade, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
        if (on) {
          if (introSeen) {
            setTarget(token ? '/(tabs)/home' : '/login');
          } else {
            setTarget('/welcome');
          }
        }
      } catch {
        if (on) setTarget('/welcome');
      }
    })();
    return () => { on = false; };
  }, [fade]);
  if (!target) return (
    <SafeAreaView style={s.root}>
      <Animated.View style={[s.center, { opacity: fade }]}>
        <Emblem size={branding.emblem.welcomeSize} accessibilityLabel="نشان رسمی افغانستان" />
        <View style={s.flagWrap}>
          <Flag width={branding.flag.welcomeWidth} height={branding.flag.welcomeHeight} animated />
        </View>
        <Text style={s.acmsText}>ACMS</Text>
        <Text style={s.subText}>سیستم مدیریت خدمات کنسولی افغانستان</Text>
        <ActivityIndicator color={color.brand} style={s.spinner} />
      </Animated.View>
    </SafeAreaView>
  );
  return <Redirect href={target} />;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.brandDeep },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  flagWrap: { marginTop: 8 },
  acmsText: { color: '#fff', fontSize: 26, fontWeight: '900', letterSpacing: 4 },
  subText: { color: '#dbe7f5', fontSize: 13, textAlign: 'center', marginTop: 2 },
  spinner: { marginTop: 16 },
});
