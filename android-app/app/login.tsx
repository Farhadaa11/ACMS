import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Linking } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { protectSensitiveScreen, unprotectSensitiveScreen } from '../src/lib/security/sensitiveScreen';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Language, translations } from '../src/lib/i18n/translations';
import { useLang } from '../src/lib/i18n/LanguageProvider';
import { mobileLogin, mobileMfaVerify, MobileAuthError, MobileAuthCode } from '../src/lib/auth/mobileAuth';
import { signupUrl } from '../src/lib/api/origin';
import { ACMSButton } from '../src/ui/ACMSButton';
import { color, radius, type, dir, MIN_TOUCH, branding, input } from '../src/ui/theme';
import { Emblem } from '../src/components/branding';

const errors: Record<Language, Record<MobileAuthCode, string>> = {
  dari: { MOBILE_AUTH_API_NOT_IMPLEMENTED: 'ورود موبایل هنوز در سرور فعال نشده است.', INVALID_CREDENTIALS: 'نام کاربری یا رمز عبور درست نیست.', ACCOUNT_LOCKED: 'حساب موقتاً قفل شده است. بعداً دوباره تلاش کنید.', RATE_LIMITED: 'تلاش‌ها زیاد بود. کمی صبر کنید.', MFA_NOT_SUPPORTED: 'تأیید دومرحله‌ای هنوز در اپ پشتیبانی نمی‌شود.', MFA_SETUP_REQUIRED: 'برای ورود، روش تأیید حساب خود را در سامانه تنظیم کنید.', MFA_DELIVERY_FAILED: 'ارسال کد تأیید انجام نشد. بعداً دوباره تلاش کنید.', NETWORK: 'اتصال به سرور برقرار نشد.', SERVER_ERROR: 'خطای سرور. دوباره تلاش کنید.', ROLE_NOT_ALLOWED: 'این اپ فقط برای شهروندان است.', MFA_INVALID: 'کد تأیید درست نیست.', MFA_CHALLENGE_EXPIRED: 'زمان تأیید به پایان رسید. دوباره وارد شوید.', MFA_CODE_FORMAT: 'کد تأیید را درست وارد کنید.', INVALID_RESPONSE: 'پاسخ سرور معتبر نبود.' },
  pashto: { MOBILE_AUTH_API_NOT_IMPLEMENTED: 'د موبایل ننوتل لا په سرور کې فعال نه دی.', INVALID_CREDENTIALS: 'کارن نوم یا پټنوم سم نه دی.', ACCOUNT_LOCKED: 'حساب موقتاً بند شوی دی. وروسته بیا هڅه وکړئ.', RATE_LIMITED: 'ډېرې هڅې وشوې. لږ انتظار وکړئ.', MFA_NOT_SUPPORTED: 'دوه پړاوه تایید لا په اپ کې نه ملاتړ کېږي.', MFA_SETUP_REQUIRED: 'د ننوتلو لپاره د خپل حساب تایید لاره په سیسټم کې تنظیم کړئ.', MFA_DELIVERY_FAILED: 'د تایید کوډ ونه لېږل شو. وروسته بیا هڅه وکړئ.', NETWORK: 'له سرور سره اړیکه ونه شوه.', SERVER_ERROR: 'د سرور ستونزه. بیا هڅه وکړئ.', ROLE_NOT_ALLOWED: 'دا اپ یوازې د اتباعو لپاره دی.', MFA_INVALID: 'د تایید کوډ سم نه دی.', MFA_CHALLENGE_EXPIRED: 'د تایید وخت پای ته ورسید. بیا ننوځئ.', MFA_CODE_FORMAT: 'د تایید کوډ سم ولیکئ.', INVALID_RESPONSE: 'د سرور ځواب معتبر نه و.' },
  en: { MOBILE_AUTH_API_NOT_IMPLEMENTED: 'Mobile sign-in is not enabled on the server yet.', INVALID_CREDENTIALS: 'Incorrect username or password.', ACCOUNT_LOCKED: 'Account temporarily locked. Try again later.', RATE_LIMITED: 'Too many attempts. Please wait.', MFA_NOT_SUPPORTED: 'Two-step verification is not supported in the app yet.', MFA_SETUP_REQUIRED: 'Configure an account verification method before signing in.', MFA_DELIVERY_FAILED: 'The verification code could not be sent. Please try again later.', NETWORK: 'Could not reach the server.', SERVER_ERROR: 'Server error. Please try again.', ROLE_NOT_ALLOWED: 'This app is for citizens only.', MFA_INVALID: 'Incorrect verification code.', MFA_CHALLENGE_EXPIRED: 'Verification expired. Please sign in again.', MFA_CODE_FORMAT: 'Enter the verification code correctly.', INVALID_RESPONSE: 'The server response was not valid.' },
};
const mfaText: Record<Language, { title: string; label: string; hint: string; back: string }> = {
  dari: { title: 'تأیید دومرحله‌ای', label: 'کد تأیید', hint: 'کدی را که دریافت کرده‌اید وارد کنید.', back: 'بازگشت' },
  pashto: { title: 'دوه پړاوه تایید', label: 'د تایید کوډ', hint: 'هغه کوډ ولیکئ چې تاسو ترلاسه کړی.', back: 'شاته' },
  en: { title: 'Two-step verification', label: 'Verification code', hint: 'Enter the code you received.', back: 'Back' },
};
const faceText: Record<Language, { title: string; hint: string; verify: string; back: string }> = {
  dari: { title: 'تأیید چهره الزامی است', hint: 'برای ورود باید هویت چهرهٔ خود را تأیید کنید. لطفاً تأیید چهره را از طریق وب تکمیل کنید.', verify: 'تأیید چهره', back: 'بازگشت به ورود' },
  pashto: { title: 'د چهره تایید لازمي دي', hint: 'له ننوتلو لپاره د خپل چهره تایید وکړئ. لطفاً د ویب تایید وکړئ.', verify: 'د چهره تایید', back: 'ننوتلو ته ستنېدل' },
  en: { title: 'Face verification required', hint: 'To sign in, you must verify your face identity. Please complete face verification via web.', verify: 'Verify Face', back: 'Back to sign in' },
};
const langs: { key: Language; label: string }[] = [{ key: 'dari', label: 'دری' }, { key: 'pashto', label: 'پښتو' }, { key: 'en', label: 'English' }];
const signupLabel: Record<Language, string> = { dari: 'حساب ندارید؟ ثبت‌نام امن', pashto: 'حساب نه لرئ؟ خوندي نوم‌لیکنه', en: 'New here? Secure registration' };

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  useEffect(() => { void protectSensitiveScreen().catch(() => {}); return () => { void unprotectSensitiveScreen().catch(() => {}); }; }, []);
  const { lang, setLang } = useLang();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [faceChallengeId, setFaceChallengeId] = useState<string | null>(null);
  const [faceSteps, setFaceSteps] = useState<string[]>([]);
  const [faceVoiceCode, setFaceVoiceCode] = useState('');
  const [faceExpiresAt, setFaceExpiresAt] = useState('');
  const [code, setCode] = useState('');
  const t = translations[lang];
  const rtl = lang !== 'en';
  const align = dir(rtl);

  const submit = async () => {
    if (busy) return;
    if (!username.trim() || !password) { setError(t.required); return; }
    setBusy(true); setError('');
    try {
      const outcome = await mobileLogin(username, password);
      if (outcome.kind === 'mfa') { setChallengeId(outcome.challengeId); setCode(''); }
      else if (outcome.kind === 'face-required') { setFaceChallengeId(outcome.challengeId); setFaceSteps(outcome.steps ?? []); setFaceVoiceCode(outcome.voiceCode ?? ''); setFaceExpiresAt(outcome.expiresAt ?? ''); setError(''); }
      else router.replace('/(tabs)/home');
    }
    catch (e) { setError(errors[lang][e instanceof MobileAuthError ? e.code : 'SERVER_ERROR']); }
    finally { setBusy(false); setPassword(''); }
  };
  const resetMfa = () => { setChallengeId(null); setFaceChallengeId(null); setFaceSteps([]); setFaceVoiceCode(''); setFaceExpiresAt(''); setCode(''); setError(''); };
  const openSignup = async () => {
    setError('');
    try { await Linking.openURL(signupUrl()); }
    catch { setError(lang === 'en' ? 'Could not open the secure registration page.' : lang === 'pashto' ? 'د خوندي نوم‌لیکنې پاڼه نه پرانیستل کېږي.' : 'صفحهٔ ثبت‌نام امن باز نشد.'); }
  };
  const submitMfa = async () => {
    if (busy || !challengeId) return;
    setBusy(true); setError('');
    try { await mobileMfaVerify(challengeId, code); setCode(''); router.replace('/(tabs)/home'); }
    catch (e) {
      const c: MobileAuthCode = e instanceof MobileAuthError ? e.code : 'SERVER_ERROR';
      setError(errors[lang][c]); setCode('');
      if (c === 'MFA_CHALLENGE_EXPIRED' || c === 'RATE_LIMITED' || c === 'ACCOUNT_LOCKED' || c === 'INVALID_RESPONSE') setChallengeId(null);
    }
    finally { setBusy(false); }
  };

  return <View style={s.root}>
    <SafeAreaView style={s.top} edges={['top']}>
      <View style={s.emblemWrap}>
        <Emblem size={branding.emblem.loginSize} accessibilityLabel={t.authority} style={s.emblemInner} />
      </View>
      <Text accessibilityRole="header" style={[s.title, align]}>{t.title}</Text>
      <Text style={[s.authority, align]}>{t.authority}</Text>
      <Text style={[s.subtitle, align]}>{t.subtitle}</Text>
    </SafeAreaView>
    <KeyboardAvoidingView style={s.sheetWrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.sheet, { paddingBottom: 24 + insets.bottom }]} keyboardShouldPersistTaps="handled">
        <View style={s.seg} accessibilityRole="tablist">
          {langs.map(l => <Pressable key={l.key} onPress={() => { setLang(l.key); setError(''); }} accessibilityRole="tab" accessibilityState={{ selected: lang === l.key }} style={[s.segItem, lang === l.key && s.segOn]}>
            <Text style={[s.segText, lang === l.key && s.segTextOn]}>{l.label}</Text></Pressable>)}
        </View>
        {challengeId ? <>
          <Text accessibilityRole="header" style={[s.label, align]}>{mfaText[lang].title}</Text>
          <Text style={[s.hint, align]}>{mfaText[lang].hint}</Text>
          <Text style={[s.label, align]}>{mfaText[lang].label}</Text>
          <TextInput value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={8} autoCapitalize="none" autoCorrect={false} autoComplete="one-time-code" textContentType="oneTimeCode" returnKeyType="done" onSubmitEditing={() => void submitMfa()} accessibilityLabel={mfaText[lang].label} style={[s.input, align]} />
        </> : faceChallengeId ? <>
          <Text accessibilityRole="header" style={[s.label, align]}>{faceText[lang].title}</Text>
          <Text style={[s.hint, align]}>{faceText[lang].hint}</Text>
          <ACMSButton label={faceText[lang].verify} onPress={() => { setError(''); router.replace({ pathname: '/face-verify', params: { challengeId: faceChallengeId, steps: JSON.stringify(faceSteps), voiceCode: faceVoiceCode, expiresAt: faceExpiresAt } }); }} />
          <ACMSButton label={faceText[lang].back} onPress={resetMfa} variant="secondary" />
        </> : <>
        <Text style={[s.label, align]}>{t.username}</Text>
        <TextInput value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" returnKeyType="next" accessibilityLabel={t.username} style={[s.input, align]} />
        <Text style={[s.label, align]}>{t.password}</Text>
        <View style={s.pwRow}>
          <TextInput value={password} onChangeText={setPassword} secureTextEntry={!show} autoCapitalize="none" autoComplete="password" textContentType="password" returnKeyType="done" onSubmitEditing={() => void submit()} accessibilityLabel={t.password} style={[s.input, s.pwInput, align]} />
          <Pressable onPress={() => setShow(v => !v)} accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} style={s.eye}><Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={22} color={color.inkMute} /></Pressable>
        </View>
        </>}
        {error ? <View style={s.error} accessibilityLiveRegion="polite"><Ionicons name="alert-circle" size={18} color={color.danger} /><Text style={[s.errorText, align]}>{error}</Text></View> : null}
        <ACMSButton label={t.login} onPress={() => void (challengeId ? submitMfa() : submit())} loading={busy} />
        {!challengeId ? <Pressable onPress={() => router.push('/password-recovery')} style={{ alignSelf: 'center', minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 10 }}><Text style={{ color: color.brand, fontWeight: '700', textAlign: 'center' }}>{lang === 'en' ? 'Forgot password?' : lang === 'pashto' ? 'پټنوم مو هېر کړی؟' : 'فراموشی رمز عبور؟'}</Text></Pressable> : null}
        {!challengeId ? <Pressable onPress={() => void openSignup()} style={{ alignSelf: 'center', minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 10 }}><Text style={{ color: color.brand, fontWeight: '700', textAlign: 'center' }}>{signupLabel[lang]}</Text></Pressable> : null}
        {challengeId ? <ACMSButton label={mfaText[lang].back} onPress={resetMfa} variant="secondary" /> : null}
        <Text style={[s.hint, align]}>{t.loginHint}</Text>
        <View style={s.secure}><Ionicons name="lock-closed" size={14} color={color.brand} /><Text style={s.secureText}>{t.secure} · HTTPS</Text></View>
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b2f5c' },
  top: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 42, gap: 6, alignItems: 'center' },
  emblemWrap: { width: branding.emblem.loginSize + 24, height: branding.emblem.loginSize + 24, borderRadius: (branding.emblem.loginSize + 24) / 2, backgroundColor: 'rgba(255,255,255,0.96)', borderWidth: 2, borderColor: 'rgba(255,255,255,0.58)', alignItems: 'center', justifyContent: 'center', padding: 8, marginBottom: 8 }, emblemInner: { backgroundColor: 'transparent', borderWidth: 0, padding: 0 },
  title: { ...type.display, color: color.onBrand, textAlign: 'center', fontSize: 23 }, authority: { ...type.small, color: '#f1f5fb', textAlign: 'center', fontWeight: '700' }, subtitle: { ...type.small, color: '#dbe7f5', textAlign: 'center', marginTop: 4 },
  sheetWrap: { flex: 1, backgroundColor: color.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, marginTop: -24 },
  sheet: { padding: 24, gap: 6, maxWidth: 560, width: '100%', alignSelf: 'center' },
  seg: { flexDirection: 'row', backgroundColor: color.brandTint, borderRadius: radius.md, padding: 4, marginBottom: 14 },
  segItem: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm }, segOn: { backgroundColor: color.surface },
  segText: { ...type.small, fontWeight: '700', color: color.inkSoft }, segTextOn: { color: color.brand },
  label: { ...type.small, fontWeight: '700', color: color.ink, marginTop: 8 },
  input: { minHeight: input.height, backgroundColor: color.surface, borderColor: color.line, borderWidth: input.borderWidth, borderRadius: input.borderRadius, paddingHorizontal: input.paddingHorizontal, color: color.ink, fontSize: input.fontSize, marginBottom: 6 },
  pwRow: { justifyContent: 'center' }, pwInput: { paddingEnd: 52 }, eye: { position: 'absolute', end: 4, top: 4, width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: color.dangerTint, borderRadius: radius.sm, padding: 12, marginVertical: 8 }, errorText: { ...type.small, color: color.danger, flex: 1 },
  hint: { ...type.small, color: color.inkMute, marginTop: 10 },
  secure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 18 }, secureText: { fontSize: 12, color: color.inkMute },
});
