import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { mobileFaceComplete, MobileAuthError } from '../src/lib/auth/mobileAuth';
import { color, radius, type } from '../src/ui/theme';

/**
 * مقصد deep-link مرورگر پس از تکمیل مراحل چهره در وب (acms://face-verified?challengeId=…).
 * نتیجهٔ نهایی همیشه از سرور گرفته می‌شود؛ موفقیت فقط با پاسخ ACCEPT/REVIEW سرور معتبر است.
 */
export default function FaceVerifiedScreen() {
  const router = useRouter();
  const { challengeId } = useLocalSearchParams<{ challengeId?: string }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!challengeId) { if (alive) { setError('شناسهٔ چالش یافت نشد؛ دوباره وارد شوید.'); setBusy(false); } return; }
      try {
        const r = await mobileFaceComplete(challengeId);
        if (!alive) return;
        if (r.ok) router.replace('/(tabs)/home');
        else { setError('تأیید کامل نشد؛ دوباره تلاش کنید.'); setBusy(false); }
      } catch (e) {
        if (!alive) return;
        setError(e instanceof MobileAuthError && e.status === 409
          ? 'مراحل وب هنوز کامل نشده است؛ به ورود برگردید و دوباره تلاش کنید.'
          : 'خطای سرور. دوباره وارد شوید.');
        setBusy(false);
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeId]);

  return (
    <SafeAreaView style={s.root}>
      <View style={s.body}>
        {busy ? (
          <>
            <ActivityIndicator size="large" color={color.brand} />
            <Text style={s.text}>در حال بررسی نتیجهٔ تأیید از سرور…</Text>
          </>
        ) : (
          <>
            <Ionicons name="alert-circle" size={36} color={color.danger} />
            <Text style={s.text}>{error}</Text>
            <Pressable style={s.button} onPress={() => router.replace('/login')}>
              <Text style={s.buttonText}>بازگشت به ورود</Text>
            </Pressable>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  text: { ...type.small, color: color.ink, textAlign: 'center', lineHeight: 22 },
  button: { backgroundColor: color.brand, borderRadius: radius.md, paddingVertical: 14, paddingHorizontal: 24 },
  buttonText: { color: color.onBrand, fontWeight: '700', fontSize: 15 },
});
