import React, {useEffect, useState} from 'react';
import {View, Text, Pressable, StyleSheet, ActivityIndicator} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useLocalSearchParams, useRouter} from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import {Ionicons} from '@expo/vector-icons';
import {Emblem} from '../src/components/branding';
import {Language, translations} from '../src/lib/i18n/translations';
import {useLang} from '../src/lib/i18n/LanguageProvider';
import {mobileFaceComplete, MobileAuthError} from '../src/lib/auth/mobileAuth';
import {ACMSButton} from '../src/ui/ACMSButton';
import {color, radius, type, dir, MIN_TOUCH} from '../src/ui/theme';
import {Linking} from 'react-native';
import {signupUrl} from '../src/lib/api/origin';

const faceVerifyCopy: Record<Language, {title: string; subtitle: string; localAuth: string; webLink: string; back: string; success: string; error: string; biometricNotAvailable: string}> = {
  dari: {
    title: 'تأیید چهره',
    subtitle: 'برای ادامه ورود، هویت چهرهٔ شما باید تأیید شود.',
    localAuth: 'تأیید با بیومتریک دستگاه',
    webLink: 'تأیید از طریق وب',
    back: 'بازگشت به ورود',
    success: 'تأیید چهره با موفقیت انجام شد.',
    error: 'تأیید چهره انجام نشد. دوباره تلاش کنید.',
    biometricNotAvailable: 'احراز هویت بیومتریک در این دستگاه در دسترس نیست.'
  },
  pashto: {
    title: 'د چهره تایید',
    subtitle: 'له دوام ننوتلو لپاره د خپل چهره تایید وکړئ.',
    localAuth: 'د دستگاه بیومتریک تایید',
    webLink: 'تایید د ویب مینې',
    back: 'ننوتلو ته ستنېدل',
    success: 'د چهره تایید په موفقیت شوه.',
    error: 'د چهره تایید نه شوه. د نویه کوش وکړئ.',
    biometricNotAvailable: 'د دستگاه بیومتریک تایید ل آمدلی نه وکړئ.',
  },
  en: {
    title: 'Face Verification',
    subtitle: 'Your face identity must be verified to continue signing in.',
    localAuth: 'Authenticate with device biometrics',
    webLink: 'Complete via web',
    back: 'Back to sign in',
    success: 'Face verification completed successfully.',
    error: 'Face verification failed. Please try again.',
    biometricNotAvailable: 'Biometric authentication is not available on this device.'
  }
};

export default function FaceVerifyScreen() {
  const router = useRouter();
  const {challengeId} = useLocalSearchParams<{ challengeId?: string }>();
  const {lang} = useLang();
  const t = faceVerifyCopy[lang];
  const rtl = lang !== 'en';
  const align = dir(rtl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!challengeId) {
      setError('شناسه چالش پیدا نشد.');
      router.replace('/login');
    }
  }, [challengeId, router]);

  const verifyWithLocalAuth = async () => {
    setBusy(true);
    setError('');
    try {
      const available = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!available || !enrolled) {
        setError(t.biometricNotAvailable);
        setBusy(false);
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'تأیید هویت برای ورود به ACMS',
        cancelLabel: 'لغو',
      });
      if (!result.success) {
        setError('احراز هویت دستگاه رد شد.');
        setBusy(false);
        return;
      }
      if (!challengeId) throw new Error('no-challenge');
      const result2 = await mobileFaceComplete(challengeId);
      if (result2.review) {
        router.replace('/(tabs)/home');
      } else if (result2.ok) {
        router.replace('/(tabs)/home');
      } else {
        setError(t.error);
        setBusy(false);
      }
    } catch (e) {
      const code = e instanceof MobileAuthError ? e.code : 'SERVER_ERROR';
      setError(code === 'INVALID_RESPONSE' ? t.error : 'خطای سرور.');
      setBusy(false);
    }
  };

  const openWeb = async () => {
    try {
      await Linking.openURL(signupUrl());
    } catch {
      setError('صفحهٔ وب باز نشد.');
    }
  };

  return (
    <SafeAreaView style={s.root}>
      <View style={s.top}>
        <View style={s.emblemWrap}>
          <Emblem size={56} accessibilityLabel="نشان رسمی افغانستان" />
        </View>
        <Text accessibilityRole="header" style={[s.title, align]}>{t.title}</Text>
        <Text style={[s.subtitle, align]}>{t.subtitle}</Text>
      </View>
      <View style={s.body}>
        {busy ? (
          <View style={s.loading}>
            <ActivityIndicator size="large" color={color.brand} />
            <Text style={s.loadingText}>در حال پردازش...</Text>
          </View>
        ) : (
          <>
            <Pressable style={s.button} onPress={verifyWithLocalAuth} disabled={busy}>
              <Ionicons name="finger-print" size={24} color={color.onBrand} />
              <Text style={s.buttonText}>{t.localAuth}</Text>
            </Pressable>
            <Pressable style={s.buttonOutline} onPress={openWeb} disabled={busy}>
              <Ionicons name="globe" size={24} color={color.brand} />
              <Text style={s.buttonOutlineText}>{t.webLink}</Text>
            </Pressable>
          </>
        )}
        {error && (
          <View style={s.error}>
            <Ionicons name="alert-circle" size={18} color={color.danger} />
            <Text style={s.errorText}>{error}</Text>
          </View>
        )}
        <Pressable style={s.backButton} onPress={() => router.replace('/login')}>
          <Ionicons name="arrow-back" size={20} color={color.brand} />
          <Text style={s.backText}>{t.back}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: {flex: 1, backgroundColor: color.bg},
  top: {padding: 24, paddingTop: 16, alignItems: 'center', gap: 10},
  emblemWrap: {width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(255,255,255,0.96)', borderWidth: 2, borderColor: 'rgba(255,255,255,0.58)', alignItems: 'center', justifyContent: 'center', marginBottom: 8},
  title: {...type.display, color: color.ink, textAlign: 'center', fontSize: 20},
  subtitle: {...type.small, color: color.inkMute, textAlign: 'center', marginTop: 4, lineHeight: 22},
  body: {padding: 24, gap: 16, flex: 1, justifyContent: 'center'},
  button: {backgroundColor: color.brand, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8},
  buttonText: {color: color.onBrand, fontWeight: '700', fontSize: 15},
  buttonOutline: {borderWidth: 1, borderColor: color.brand, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8, backgroundColor: 'transparent'},
  buttonOutlineText: {color: color.brand, fontWeight: '700', fontSize: 15},
  error: {flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: color.dangerTint, borderRadius: radius.sm, padding: 12, marginTop: 16},
  errorText: {...type.small, color: color.danger, flex: 1},
  loading: {alignItems: 'center', gap: 10},
  loadingText: {...type.small, color: color.inkMute},
  backButton: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 16},
  backText: {color: color.brand, fontWeight: '700', fontSize: 14},
});
