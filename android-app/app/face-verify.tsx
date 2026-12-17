import React, { useCallback, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Emblem } from '../src/components/branding';
import { Language } from '../src/lib/i18n/translations';
import { useLang } from '../src/lib/i18n/LanguageProvider';
import { mobileFaceComplete, MobileAuthError } from '../src/lib/auth/mobileAuth';
import { faceLoginUrl } from '../src/lib/api/origin';
import { color, radius, type, dir } from '../src/ui/theme';

/**
 * احراز چهرهٔ ورود موبایل: مراحل دوربین (FACE/YAW/PITCH) در صفحهٔ وبِ ادامهٔ چالش (/face-login) انجام می‌شود —
 * همان مسیر وب که تطبیق چهره و ضدجعل سرور را دارد. بیومتریک دستگاه به‌هیچ‌وجه جایگزین تطبیق چهرهٔ سرور نیست،
 * پس اینجا فقط دو کار انجام می‌شود: بازکردن صفحهٔ وب، و بررسی نتیجه از سرور (face-complete) پس از بازگشت.
 * تا وقتی مراحل وب کامل نشده، سرور INVALID_OR_BUSY می‌دهد و توکنی صادر نمی‌شود.
 */
const copy: Record<Language, { title: string; subtitle: string; openWeb: string; check: string; back: string; notDone: string; badLink: string; serverError: string; openFailed: string }> = {
  dari: {
    title: 'تأیید چهره',
    subtitle: 'برای ادامهٔ ورود، مراحل تأیید چهره با دوربین را در صفحهٔ امن وب کامل کنید؛ سپس به اپ بازگردید.',
    openWeb: 'ادامهٔ تأیید با دوربین (وب)',
    check: 'بررسی نتیجهٔ تأیید',
    back: 'بازگشت به ورود',
    notDone: 'تأیید هنوز کامل نشده است؛ مراحل وب را تا پایان انجام دهید و دوباره بررسی کنید.',
    badLink: 'اطلاعات چالش ناقص است؛ به ورود برگردید و دوباره وارد شوید.',
    serverError: 'خطای سرور. دوباره تلاش کنید.',
    openFailed: 'صفحهٔ تأیید وب باز نشد.',
  },
  pashto: {
    title: 'د چهره تایید',
    subtitle: 'له دوام ننوتلو لپاره د ویب په خوندي پاڼه کې د کیمرې برخې بشپړې کړئ؛ بیا اپ ته ورګرځئ.',
    openWeb: 'له کیمرې سره دوام (ویب)',
    check: 'د تایید پایله وګورئ',
    back: 'ننوتلو ته ستنېدل',
    notDone: 'تایید لا بشپړه نه ده؛ د ویب برخې تر پایې بشپړې کړئ او بیا وګورئ.',
    badLink: 'د ننګونې معلومات نیمګړي دي؛ ننوتلو ته ستون شئ او بیا ننوځئ.',
    serverError: 'د سرور تېروتنه. بیا هڅه وکړئ.',
    openFailed: 'د ویب تایید پاڼه نه پرانیستل کېږي.',
  },
  en: {
    title: 'Face Verification',
    subtitle: 'Complete the camera face-verification steps on the secure web page, then return to the app.',
    openWeb: 'Continue with camera (web)',
    check: 'Check verification result',
    back: 'Back to sign in',
    notDone: 'Verification is not complete yet; finish the web steps and check again.',
    badLink: 'Challenge details are missing; go back and sign in again.',
    serverError: 'Server error. Please try again.',
    openFailed: 'Could not open the web verification page.',
  },
};

function parseSteps(raw: string | undefined): string[] {
  if (!raw) return [];
  try { const j = JSON.parse(raw); return Array.isArray(j) ? j.filter((x) => typeof x === 'string') : []; } catch { return []; }
}

export default function FaceVerifyScreen() {
  const router = useRouter();
  const { challengeId, steps: stepsParam, voiceCode, expiresAt } = useLocalSearchParams<{ challengeId?: string; steps?: string; voiceCode?: string; expiresAt?: string }>();
  const { lang } = useLang();
  const t = copy[lang];
  const rtl = lang !== 'en';
  const align = dir(rtl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const steps = parseSteps(stepsParam);
  const linkValid = !!challengeId && steps.length === 4;

  const checkResult = useCallback(async () => {
    if (!challengeId || busy) return;
    setBusy(true);
    try {
      const r = await mobileFaceComplete(challengeId);
      if (r.ok) { router.replace('/(tabs)/home'); return; }
      setError(t.notDone);
    } catch (e) {
      // 409 = مراحل هنوز کامل نشده (INVALID_OR_BUSY)؛ خطای فنی/هویت جداگانه نمایش داده می‌شود، هرگز «تطبیق» فرض نمی‌شود.
      if (e instanceof MobileAuthError && e.status === 409) setError(t.notDone);
      else setError(t.serverError);
    } finally { setBusy(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeId, router]);

  // پس از بازگشت از مرورگر (تکمیل مراحل وب)، نتیجه خودکار از سرور بررسی می‌شود؛ فوکوس اول صفحه بررسی نمی‌کند.
  const firstFocusRef = useRef(true);
  useFocusEffect(useCallback(() => {
    if (firstFocusRef.current) { firstFocusRef.current = false; return; }
    void checkResult();
  }, [checkResult]));

  const openWeb = async () => {
    if (!linkValid) { setError(t.badLink); return; }
    setError('');
    try { await Linking.openURL(faceLoginUrl({ challengeId: challengeId!, steps, voiceCode, expiresAt })); }
    catch { setError(t.openFailed); }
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
            <Text style={s.loadingText}>…</Text>
          </View>
        ) : (
          <>
            <Pressable style={s.button} onPress={openWeb} disabled={!linkValid}>
              <Ionicons name="camera-outline" size={24} color={color.onBrand} />
              <Text style={s.buttonText}>{t.openWeb}</Text>
            </Pressable>
            <Pressable style={s.buttonOutline} onPress={() => void checkResult()} disabled={!challengeId}>
              <Ionicons name="shield-checkmark-outline" size={24} color={color.brand} />
              <Text style={s.buttonOutlineText}>{t.check}</Text>
            </Pressable>
          </>
        )}
        {!linkValid && <Text style={[s.hint, align]}>{t.badLink}</Text>}
        {error ? (
          <View style={s.error}>
            <Ionicons name="alert-circle" size={18} color={color.danger} />
            <Text style={s.errorText}>{error}</Text>
          </View>
        ) : null}
        <Pressable style={s.backButton} onPress={() => router.replace('/login')}>
          <Ionicons name="arrow-back" size={20} color={color.brand} />
          <Text style={s.backText}>{t.back}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  top: { padding: 24, paddingTop: 16, alignItems: 'center', gap: 10 },
  emblemWrap: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(255,255,255,0.96)', borderWidth: 2, borderColor: 'rgba(255,255,255,0.58)', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  title: { ...type.display, color: color.ink, textAlign: 'center', fontSize: 20 },
  subtitle: { ...type.small, color: color.inkMute, textAlign: 'center', marginTop: 4, lineHeight: 22 },
  body: { padding: 24, gap: 16, flex: 1, justifyContent: 'center' },
  hint: { ...type.small, color: color.inkMute, textAlign: 'center' },
  button: { backgroundColor: color.brand, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 },
  buttonText: { color: color.onBrand, fontWeight: '700', fontSize: 15 },
  buttonOutline: { borderWidth: 1, borderColor: color.brand, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8, backgroundColor: 'transparent' },
  buttonOutlineText: { color: color.brand, fontWeight: '700', fontSize: 15 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: color.dangerTint, borderRadius: radius.sm, padding: 12, marginTop: 16 },
  errorText: { ...type.small, color: color.danger, flex: 1 },
  loading: { alignItems: 'center', gap: 10 },
  loadingText: { ...type.small, color: color.inkMute },
  backButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 16 },
  backText: { color: color.brand, fontWeight: '700', fontSize: 14 },
});
