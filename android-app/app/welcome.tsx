import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, ImageBackground, Animated, Easing, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as SecureStore from 'expo-secure-store';
import { color, branding, type, radius } from '../src/ui/theme';
import { OfficialHeader, Flag } from '../src/components/branding';
import { QURAN_AUDIO_URL } from '../src/lib/mediaSources';

const steps = [
  { lang: 'fa', dir: 'rtl' as const, heading: 'خوش آمدید به خدمات کنسولی آنلاین سفارت امارت اسلامی افغانستان.', message: 'لطفاً اطلاعات خود را با دقت و به‌صورت صحیح وارد نمایید.', audio: require('../assets/audio/welcome-fa.mp3') },
  { lang: 'ps', dir: 'rtl' as const, heading: 'د افغانستان اسلامي امارت سفارت د انلاین قونسلي خدمتونو ته ښه راغلاست.', message: 'مهرباني وکړئ خپل معلومات په دقت او سم ډول داخل کړئ.', audio: require('../assets/audio/welcome-ps.mp3') },
  { lang: 'en', dir: 'ltr' as const, heading: 'Welcome to the Online Consular Services of the Embassy of the Islamic Emirate of Afghanistan.', message: 'Please enter your information carefully and accurately.', audio: require('../assets/audio/welcome-en.mp3') },
];
const verse = 'وَتَعَاوَنُوا عَلَى الْبِرِّ وَالتَّقْوَىٰ';
const translations = ['و در نیکوکاری و پرهیزگاری با یکدیگر همکاری کنید.', 'او په نیکۍ او پرهېزګارۍ کې يو له بل سره همکاري وکړئ.', 'And cooperate in righteousness and piety.'];
const refs = ['سورهٔ مائده، آیهٔ ۲', 'د المائده سورت، ۲ آیت', 'Surah Al-Ma’idah, 5:2'];
export default function WelcomeScreen() {
  const router = useRouter();
  const player = useAudioPlayer(steps[0].audio);
  const status = useAudioPlayerStatus(player);
  const quranPlayer = useAudioPlayer({ uri: QURAN_AUDIO_URL });
  const quranStatus = useAudioPlayerStatus(quranPlayer);
  const [quranPlaying, setQuranPlaying] = useState(false);
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const indexRef = useRef(0);
  const fade = React.useRef(new Animated.Value(0)).current;
  useEffect(() => { if (quranStatus.didJustFinish) setQuranPlaying(false); }, [quranStatus.didJustFinish]);
  const toggleQuran = () => {
    if (quranPlaying) { quranPlayer.pause(); setQuranPlaying(false); return; }
    player.pause(); quranPlayer.play(); setQuranPlaying(true);
  };
  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    try { await SecureStore.setItemAsync('acms_intro_seen', '1'); } catch { /* continue into app */ }
    let target: '/login' | '/(tabs)/home' = '/login';
    try { if (await SecureStore.getItemAsync('acms_session_token')) target = '/(tabs)/home'; } catch { /* use login */ }
    router.replace(target as never);
  };
  const start = () => { quranPlayer.pause(); setQuranPlaying(false); setStarted(true); player.volume = muted ? 0 : 1; player.play(); Animated.timing(fade, { toValue: 0, duration: 400, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); };
  const skip = () => { player.pause(); quranPlayer.pause(); setQuranPlaying(false); void finish(); };
  useEffect(() => {
    if (!started || !status.didJustFinish) return;
    const next = indexRef.current + 1;
    if (next >= steps.length) { void finish(); return; }
    indexRef.current = next; setIndex(next); player.replace(steps[next].audio); player.volume = muted ? 0 : 1; player.play();
  }, [status.didJustFinish, started]);
  useEffect(() => { player.volume = muted ? 0 : 1; }, [muted]);
  return <View style={s.root}>
    <Animated.View style={[s.overlay, { opacity: fade }]}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} style={s.scrollView}>
        <ImageBackground source={require('../assets/embassy.jpg')} style={s.building} imageStyle={s.buildingImage}>
          <View style={s.buildingShade} />
          <OfficialHeader
            title="امارت اسلامی افغانستان"
            subtitle="سفارت در جمهوری اسلامی ایران"
            emblemSize={branding.emblem.welcomeSize}
            rtl
          />
        </ImageBackground>
        <View style={s.flagRow}>
          <View style={s.flagWrap}>
            <Flag width={branding.flag.welcomeWidth} height={branding.flag.welcomeHeight} animated />
          </View>
          <Text style={s.flagCaption}>پرچم افغانستان</Text>
        </View>
        <View style={s.brand}>
          <Text style={s.brandText}>ACMS</Text>
          <Text style={s.brandSub}>سیستم مدیریت خدمات کنسولی افغانستان</Text>
          <Text style={s.tagline}>دسترسی آنلاین به خدمات کنسولی افغانستان</Text>
        </View>
        <View style={s.verse}>
          <Text style={s.arabic}>{verse}</Text>
          <Text style={s.translation}>{translations[index]}</Text>
          <Text style={s.ref}>{refs[index]}</Text>
        </View>
        <View style={s.copy}>
          <Text style={[s.heading, steps[index].dir === 'ltr' && s.ltr]}>{steps[index].heading}</Text>
          <Text style={[s.message, steps[index].dir === 'ltr' && s.ltr]}>{steps[index].message}</Text>
        </View>
        {!started ? <Pressable accessibilityRole="button" onPress={start} disabled={finishing} style={s.start}>
          <Text style={s.startText}>شروع پیام خوش‌آمدگویی / Start</Text>
        </Pressable> : <View style={s.playing}>
          <ActivityIndicator color="#d6b46a" />
          <Text style={s.playingText}>{steps[index].lang === 'fa' ? 'در حال پخش پیام خوش‌آمدگویی' : steps[index].lang === 'ps' ? 'د ښه راغلاست پیغام غږېږي' : 'Playing welcome message'}</Text>
        </View>}
        {finishing ? <View style={s.loading}>
          <ActivityIndicator color="#ffffff" />
          <Text style={s.loadingText}>در حال بارگذاری…</Text>
        </View> : null}
        <Pressable accessibilityRole="button" onPress={toggleQuran} style={s.quranButton}><Text style={s.quranButtonText}>{quranPlaying ? '⏸ توقف تلاوت قرآن' : '▶ تلاوت آیه قرآن (المائده ۵:۲)'}</Text></Pressable>
        <View style={s.controls}>
          <Pressable onPress={() => setMuted(v => !v)} accessibilityRole="button" accessibilityLabel={muted ? 'فعال‌سازی صدا' : 'بی‌صدا'} style={s.control}><Text style={s.controlText}>{muted ? '🔊 فعال‌سازی صدا' : '🔇 بی‌صدا'}</Text></Pressable>
          <Pressable onPress={skip} disabled={finishing} accessibilityRole="button" accessibilityLabel="رد کردن" style={s.control}><Text style={s.controlText}>رد کردن / Skip</Text></Pressable>
        </View>
        <View style={s.footer}><Text style={s.foot}>سفارت امارت اسلامی افغانستان · خدمات کنسولی آنلاین</Text></View>
      </ScrollView>
    </Animated.View>
  </View>;
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F2F6FC' },
  overlay: { flex: 1 },
  scrollView: { flex: 1 },
  content: { padding: 18, paddingBottom: 0, gap: 14, alignItems: 'center' },
  building: { width: '100%', height: branding.banner.welcomeHeight, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  buildingImage: { borderRadius: 24 },
  buildingShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(7,29,78,0.52)' },
  brand: { alignItems: 'center', width: '100%', borderRadius: 24, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#D8E2F0' },
  brandText: { fontSize: 30, fontWeight: '900', color: '#0B2A6B', letterSpacing: 4 },
  brandSub: { fontSize: 14, color: '#0B2A6B', marginTop: 3, fontWeight: '800', textAlign: 'center' },
  tagline: { fontSize: 12, color: '#667085', marginTop: 5, textAlign: 'center' },
  flagRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, marginTop: 10 },
  flagWrap: { borderRadius: radius.sm, overflow: 'hidden', elevation: 4, shadowColor: color.brand, shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  verse: { alignItems: 'center', gap: 4, width: '100%', borderRadius: 18, backgroundColor: '#ffffff', padding: 12, borderWidth: 1, borderColor: '#D8E2F0' },
  arabic: { color: '#0B2A6B', fontSize: 20, textAlign: 'center', lineHeight: 34 },
  translation: { color: '#34435C', fontSize: 13, textAlign: 'center', lineHeight: 21 },
  ref: { color: '#667085', fontSize: 11 },
  flagCaption: { color: '#0B2A6B', fontSize: 13, textAlign: 'center', fontWeight: '700', marginTop: 6 },
  copy: { alignItems: 'center', gap: 6, minHeight: 72, justifyContent: 'center', paddingHorizontal: 6 },
  heading: { fontSize: 16, fontWeight: '800', color: '#101828', textAlign: 'center', lineHeight: 26 },
  message: { fontSize: 13, color: '#34435C', textAlign: 'center', lineHeight: 21 },
  ltr: { writingDirection: 'ltr' },
  start: { backgroundColor: '#0B2A6B', paddingHorizontal: 28, paddingVertical: 14, borderRadius: 14, elevation: 3, minHeight: 48, justifyContent: 'center' },
  startText: { color: '#fff', fontWeight: '800', fontSize: 14, textAlign: 'center' },
  playing: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  playingText: { color: '#0B2A6B', fontSize: 12 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, backgroundColor: '#0B2A6B', borderRadius: 12 },
  loadingText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  quranButton: { borderWidth: 1, borderColor: '#D8E2F0', backgroundColor: '#ffffff', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, minHeight: 48, justifyContent: 'center' },
  quranButtonText: { color: '#0B2A6B', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  controls: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' },
  control: { borderWidth: 1, borderColor: '#D8E2F0', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#fff', minHeight: 44, justifyContent: 'center' },
  controlText: { color: '#0B2A6B', fontSize: 12 },
  footer: { width: '110%', backgroundColor: '#0B2A6B', borderTopLeftRadius: 48, borderTopRightRadius: 22, paddingHorizontal: 18, paddingVertical: 20, marginTop: 4 },
  foot: { color: '#ffffff', fontSize: 11, textAlign: 'center' },
});
