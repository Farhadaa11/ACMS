import React, { useEffect, useState } from 'react';
import { Text, View, StyleSheet, ActivityIndicator, Pressable, Alert, TextInput } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { Screen } from '../../src/ui/Screen';
import { ACMSCard } from '../../src/ui/ACMSCard';
import { ACMSButton } from '../../src/ui/ACMSButton';
import { color, branding } from '../../src/ui/theme';
import { Emblem } from '../../src/components/branding';
import Constants from 'expo-constants';
import { authenticateForLocalUnlock } from '../../src/lib/auth/localBiometric';
import { useRouter } from 'expo-router';
import { useAccount } from '../../src/lib/state/queries';
import { useLang } from '../../src/lib/i18n/LanguageProvider';
import { mobileLogout } from '../../src/lib/auth/mobileAuth';
import { startPhoneVerification, verifyPhoneCode } from '../../src/lib/api/account';
import { readAccessToken, readRefreshToken } from '../../src/lib/auth/tokenStore';
const GREEN = color.brand;
type DeviceInfo = { hardware: boolean; enrolled: boolean; types: string[] };
export default function Profile() {
  const router = useRouter();
  const { lang, setLang, rtl, t } = useLang();
  const account = useAccount();
  const u = account.data?.user;
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [phoneChallenge, setPhoneChallenge] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneMessage, setPhoneMessage] = useState('');
  const [sessionPresent, setSessionPresent] = useState(false);
  const [sessionBusy, setSessionBusy] = useState(false);
  const inspectSession = async () => { try { const [access, refresh] = await Promise.all([readAccessToken(), readRefreshToken()]); setSessionPresent(Boolean(access && refresh)); } catch { setSessionPresent(false); } };
  const inspect = async () => { try { const [hardware, enrolled, types] = await Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync(), LocalAuthentication.supportedAuthenticationTypesAsync()]); setDevice({ hardware, enrolled, types: types.map(t => t === LocalAuthentication.AuthenticationType.FINGERPRINT ? 'اثر انگشت' : t === LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION ? 'تشخیص چهره' : t === LocalAuthentication.AuthenticationType.IRIS ? 'عنبیه' : 'نوع دیگر') }); } catch { setDevice({ hardware: false, enrolled: false, types: [] }); } };
  useEffect(() => { void inspect(); void inspectSession(); }, []);
  const doLogout = async () => {
    setSessionBusy(true);
    try {
      const r = await mobileLogout();
      if (!r.serverRevoked) {
        Alert.alert('توجه', 'نشست محلی حذف شد، اما لغو نشست در سرور تأیید نشد. در صورت نگرانی رمز عبور را تغییر دهید.');
      }
      router.replace('/login');
    } catch {
      await inspectSession();
      setMessage('حذف توکن‌ها کامل تأیید نشد؛ دوباره تلاش کنید.');
    } finally {
      setSessionBusy(false);
    }
  };
  const logout = () => Alert.alert('خروج از حساب', 'از حساب خود خارج می‌شوید و نشست این دستگاه در سرور لغو می‌شود.', [{ text: 'انصراف', style: 'cancel' }, { text: 'خروج', style: 'destructive', onPress: doLogout }]);
  const test = async () => { setBusy(true); setMessage(''); try { const result = await authenticateForLocalUnlock(); setMessage(result.success ? 'تأیید بیومتریک دستگاه موفق بود. این نتیجه فقط قفل محلی را آزمایش می‌کند.' : 'تأیید انجام نشد: ' + (result.reason || 'نامشخص')); } catch { setMessage('امکان اجرای تأیید بیومتریک در این دستگاه وجود ندارد.'); } finally { setBusy(false); } };
  const phoneStart = async () => { if (phoneBusy) return; setPhoneBusy(true); setPhoneMessage(''); try { const d = await startPhoneVerification(); if (d.alreadyVerified) { setPhoneMessage('شماره موبایل قبلاً تأیید شده است.'); setPhoneChallenge(''); return } setPhoneChallenge(d.challengeId || ''); setPhoneCode(''); setPhoneMessage(d.maskedPhone ? `کد به ${d.maskedPhone} ارسال شد.` : 'کد به شماره ثبت‌شده ارسال شد.'); } catch (e) { setPhoneMessage(e instanceof Error ? e.message : 'ارسال کد انجام نشد.'); } finally { setPhoneBusy(false); } };
  const phoneVerify = async () => { if (phoneBusy || phoneCode.length !== 6) return; setPhoneBusy(true); setPhoneMessage(''); try { await verifyPhoneCode(phoneChallenge, phoneCode); setPhoneChallenge(''); setPhoneCode(''); setPhoneMessage('شماره موبایل تأیید شد؛ اکنون بازیابی پیامکی فعال است.'); } catch (e) { setPhoneMessage(e instanceof Error ? e.message : 'تأیید کد انجام نشد.'); } finally { setPhoneBusy(false); } };
  const languageItems = [['dari', 'دری'], ['pashto', 'پښتو'], ['en', 'English']];
  return <Screen title={t('tabProfile')} subtitle="پروفایل شهروند و تنظیمات دستگاه">
    <View style={s.profileHeader}><Emblem size={branding.emblem.defaultSize} accessibilityLabel="نشان رسمی افغانستان" /></View>
    <ACMSCard title="اطلاعات حساب" subtitle="از سامانه ACMS دریافت می‌شود">{account.status === 'loading' ? <ActivityIndicator color={GREEN} /> : u ? <View style={s.status}><Text style={s.body}>نام: {u.fullName || '—'}</Text><Text style={s.body}>نام کاربری: {u.username || '—'}</Text><Text style={s.body}>شماره تماس: {u.phone || '—'}</Text></View> : <Text style={s.body}>{account.error?.message || 'اطلاعات حساب در دسترس نیست.'}</Text>}{account.status === 'error' ? <ACMSButton label="تلاش دوباره" variant="secondary" onPress={() => void account.reload()} /> : null}<ACMSButton label="ویرایش پروفایل" variant="secondary" onPress={() => router.push('/(tabs)/profile-edit')} /></ACMSCard>
    <ACMSCard title="امنیت حساب" subtitle="درخواست بازیابی با همان اطلاعات تماس تأییدشدهٔ حساب انجام می‌شود."><ACMSButton label="بازیابی رمز عبور" variant="secondary" onPress={() => router.push('/password-recovery')} /></ACMSCard>
    <ACMSCard title="پیام‌ها" subtitle="اعلان‌ها و پیام‌های ثبت‌شده برای حساب شما"><ACMSButton label="مشاهدهٔ پیام‌ها" variant="secondary" onPress={() => router.push('/(tabs)/messages')} /></ACMSCard>
    <ACMSCard title="تأیید شماره موبایل" subtitle="برای فعال‌کردن بازیابی رمز از طریق پیامک، شماره ثبت‌شده را تأیید کنید.">{u?.phone ? <View style={s.status}><Text style={s.body}>شماره: {u.phone}</Text>{phoneChallenge ? <><Text style={s.body}>کد تأیید ارسال‌شده را وارد کنید.</Text><TextInput value={phoneCode} onChangeText={v => setPhoneCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} style={{ minHeight: 48, borderWidth: 1, borderColor: '#d8e6dd', borderRadius: 12, paddingHorizontal: 12, textAlign: 'center', letterSpacing: 6 }} /><ACMSButton label="تأیید کد" onPress={() => void phoneVerify()} disabled={phoneCode.length !== 6 || phoneBusy} loading={phoneBusy} /></> : <ACMSButton label="ارسال کد تأیید" onPress={() => void phoneStart()} loading={phoneBusy} />}</View> : <Text style={s.body}>شماره موبایل در حساب ثبت نشده است.</Text>}{phoneMessage ? <Text style={s.message}>{phoneMessage}</Text> : null}</ACMSCard>
    <ACMSCard title="زبان برنامه"><View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: 8, flexWrap: 'wrap' }}>{languageItems.map(([k, l]) => <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: lang === k }} onPress={() => setLang(k as any)} style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: lang === k ? GREEN : '#dfe7e2', backgroundColor: lang === k ? GREEN : '#fff', justifyContent: 'center' }}><Text style={{ color: lang === k ? '#fff' : '#4b5d54', fontWeight: '700' }}>{l}</Text></Pressable>)}</View></ACMSCard>
    <ACMSCard title="بیومتریک دستگاه" subtitle="فقط قفل محلی اپ؛ جایگزین ورود یا احراز هویت سرور نیست.">{device === null ? <ActivityIndicator color={GREEN} /> : <View style={s.status}><Text style={s.body}>سخت‌افزار: {device.hardware ? 'موجود' : 'در دسترس نیست'}</Text><Text style={s.body}>ثبت بیومتریک در دستگاه: {device.enrolled ? 'انجام شده' : 'انجام نشده'}</Text><Text style={s.body}>روش‌ها: {device.types.length ? device.types.join('، ') : '—'}</Text></View>}
    <ACMSButton label="آزمایش تأیید بیومتریک" onPress={() => void test()} disabled={!device?.hardware || !device?.enrolled || busy} loading={busy} />{message ? <Text style={s.message}>{message}</Text> : null}<Pressable onPress={() => void inspect()} style={s.refresh}><Text style={s.refreshText}>تازه‌سازی وضعیت دستگاه</Text></Pressable></ACMSCard>
    <ACMSCard title="نشست محلی" subtitle="هیچ توکنی در این صفحه نمایش داده نمی‌شود.">{sessionBusy ? <ActivityIndicator color={GREEN} /> : <Text style={s.body}>وضعیت توکن ذخیره‌شده: {sessionPresent ? 'موجود' : 'وجود ندارد'}</Text>}<Pressable onPress={() => void inspectSession()} style={s.refresh}><Text style={s.refreshText}>بررسی دوباره نشست</Text></Pressable><ACMSButton label="خروج از حساب" variant="danger" onPress={logout} disabled={sessionBusy || !sessionPresent} /></ACMSCard>
    <ACMSCard title="درباره ACMS" subtitle="سیستم مدیریت خدمات کنسولی افغانستان"><Text style={s.body}>نسخهٔ برنامه: {Constants.expoConfig?.version || '—'}</Text></ACMSCard>
    <View style={s.note}><Text style={s.noteTitle}>حفاظت اطلاعات</Text><Text style={s.body}>توکن‌ها در SecureStore نگهداری می‌شوند. هیچ اطلاعات شخصی یا نتیجه بیومتریک در این صفحه ذخیره یا به سرور ارسال نمی‌شود.</Text></View>
  </Screen>;
}
const s = StyleSheet.create({ body: { color: '#52645a', fontSize: 13, lineHeight: 21, marginTop: 6 }, status: { gap: 4, marginVertical: 8 }, message: { color: GREEN, fontSize: 13, lineHeight: 20, marginTop: 12 }, refresh: { padding: 10, alignItems: 'center', marginTop: 6 }, refreshText: { color: GREEN, fontWeight: '700' }, note: { marginTop: 14, padding: 16, borderRadius: 18, backgroundColor: '#e8f2ec' }, noteTitle: { color: GREEN, fontWeight: '800', fontSize: 14 }, profileHeader: { alignItems: 'center', marginTop: 8 } });
