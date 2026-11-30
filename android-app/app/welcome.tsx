import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, Image, Animated, Easing } from 'react-native';
import { useRouter } from 'expo-router';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as SecureStore from 'expo-secure-store';
import { color } from '../src/ui/theme';

const steps = [
  { lang: 'fa', dir: 'rtl' as const, heading: 'خوش آمدید به خدمات کنسولی آنلاین سفارت امارت اسلامی افغانستان.', message: 'لطفاً اطلاعات خود را با دقت و به‌صورت صحیح وارد نمایید.', audio: require('../assets/audio/welcome-fa.mp3') },
  { lang: 'ps', dir: 'rtl' as const, heading: 'د افغانستان اسلامي امارت سفارت د انلاین قونسلي خدمتونو ته ښه راغلاست.', message: 'مهرباني وکړئ خپل معلومات په دقت او سم ډول داخل کړئ.', audio: require('../assets/audio/welcome-ps.mp3') },
  { lang: 'en', dir: 'ltr' as const, heading: 'Welcome to the Online Consular Services of the Embassy of the Islamic Emirate of Afghanistan.', message: 'Please enter your information carefully and accurately.', audio: require('../assets/audio/welcome-en.mp3') },
];
const verse = 'وَتَعَاوَنُوا عَلَى الْبِرِّ وَالتَّقْوَىٰ';
const translations = ['و در نیکوکاری و پرهیزگاری با یکدیگر همکاری کنید.', 'او په نیکۍ او پرهېزګارۍ کې یو له بل سره همکاري وکړئ.', 'And cooperate in righteousness and piety.'];
const refs = ['سورهٔ مائده، آیهٔ ۲', 'د المائده سورت، ۲ آیت', 'Surah Al-Ma’idah, 5:2'];
export default function WelcomeScreen() {
  const router = useRouter();
  const player = useAudioPlayer(steps[0].audio);
  const status = useAudioPlayerStatus(player);
  // Quran recitation: Al-Ma'idah 5:2 (ayah number 671 in sequential numbering).
  // Stream from Islamic Network; welcome speech remains bundled/offline.
  const quranPlayer = useAudioPlayer({ uri: 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/671.mp3' });
  const quranStatus = useAudioPlayerStatus(quranPlayer);
  const [quranPlaying, setQuranPlaying] = useState(false);
  const flagTurn = useRef(new Animated.Value(0)).current;
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(false);
  const indexRef = useRef(0);
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(flagTurn, { toValue: 1, duration: 4200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(flagTurn, { toValue: 0, duration: 4200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start(); return () => loop.stop();
  }, [flagTurn]);
  useEffect(() => { if (quranStatus.didJustFinish) setQuranPlaying(false); }, [quranStatus.didJustFinish]);
  const toggleQuran = () => {
    if (quranPlaying) { quranPlayer.pause(); setQuranPlaying(false); return; }
    player.pause(); quranPlayer.play(); setQuranPlaying(true);
  };
  const finish = async () => {
    try { await SecureStore.setItemAsync('acms_intro_seen', '1'); } catch { /* continue into app */ }
    let target: '/login' | '/(tabs)/home' = '/login';
    try { if (await SecureStore.getItemAsync('acms_session_token')) target = '/(tabs)/home'; } catch { /* use login */ }
    router.replace(target as never);
  };
  const start = () => { quranPlayer.pause(); setQuranPlaying(false); setStarted(true); player.volume = muted ? 0 : 1; player.play(); };
  const skip = () => { player.pause(); quranPlayer.pause(); setQuranPlaying(false); void finish(); };
  useEffect(() => {
    if (!started || !status.didJustFinish) return;
    const next = indexRef.current + 1;
    if (next >= steps.length) { void finish(); return; }
    indexRef.current = next; setIndex(next); player.replace(steps[next].audio); player.volume = muted ? 0 : 1; player.play();
  }, [status.didJustFinish, started]);
  useEffect(() => { player.volume = muted ? 0 : 1; }, [muted]);
  return <View style={s.root}>
    <View style={s.glow}/><View style={s.brand}><Text style={s.brandText}>ACMS</Text><Text style={s.brandSub}>خدمات کنسولی افغانستان</Text></View>
    <View style={s.verse}><Text style={s.arabic}>{verse}</Text><Text style={s.translation}>{translations[index]}</Text><Text style={s.ref}>{refs[index]}</Text></View>
    <Animated.View style={[s.flag3d, { transform: [{ perspective: 900 }, { rotateY: flagTurn.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '12deg'] }) }, { rotateZ: flagTurn.interpolate({ inputRange: [0, 1], outputRange: ['-1.5deg', '1.5deg'] }) }] }]}>
      <Image source={require('../assets/flag-3d-texture.png')} style={s.flagImage} resizeMode='stretch' />
    </Animated.View>
    <Text style={s.flagCaption}>امارت اسلامی افغانستان</Text>
    <View style={s.copy} key={steps[index].lang}><Text style={[s.heading, steps[index].dir === 'ltr' && s.ltr]}>{steps[index].heading}</Text><Text style={[s.message, steps[index].dir === 'ltr' && s.ltr]}>{steps[index].message}</Text></View>
    {!started ? <Pressable onPress={start} style={s.start}><Text style={s.startText}>شروع پیام خوش‌آمدگویی / Start</Text></Pressable> : <View style={s.playing}><ActivityIndicator color="#d6b46a"/><Text style={s.playingText}>{steps[index].lang === 'fa' ? 'در حال پخش پیام خوش‌آمدگویی' : steps[index].lang === 'ps' ? 'د ښه راغلاست پیغام غږېږي' : 'Playing welcome message'}</Text></View>}
    <Pressable onPress={toggleQuran} style={s.quranButton}><Text style={s.quranButtonText}>{quranPlaying ? '⏸ توقف تلاوت قرآن' : '▶ تلاوت آیه قرآن (المائده ۵:۲)'}</Text></Pressable>
    <View style={s.controls}><Pressable onPress={() => setMuted(v => !v)} style={s.control}><Text style={s.controlText}>{muted ? '🔊 فعال‌کردن صدا' : '🔇 بی‌صدا'}</Text></Pressable><Pressable onPress={skip} style={s.control}><Text style={s.controlText}>رد کردن / Skip</Text></Pressable></View>
    <Text style={s.foot}>سفارت امارت اسلامی افغانستان · خدمات کنسولی آنلاین</Text>
  </View>;
}
const s = StyleSheet.create({root:{flex:1,backgroundColor:'#071e37',padding:24,justifyContent:'space-between',alignItems:'center'},glow:{position:'absolute',top:-130,left:-80,width:330,height:330,borderRadius:180,backgroundColor:'#164e80',opacity:.28},brand:{alignItems:'center',marginTop:16},brandText:{fontSize:31,fontWeight:'900',color:'#f4d28d',letterSpacing:4},brandSub:{fontSize:13,color:'#d7e5f4',marginTop:6},verse:{alignItems:'center',gap:10,marginTop:22},arabic:{color:'#f5d992',fontSize:25,textAlign:'center',lineHeight:42},translation:{color:'#edf4fa',fontSize:15,textAlign:'center',lineHeight:26},ref:{color:'#9fb7d0',fontSize:12},flag3d:{width:224,height:112,alignItems:'center',justifyContent:'center',borderRadius:8,backgroundColor:'#fff',overflow:'hidden',elevation:10,shadowColor:'#000',shadowOpacity:.3,shadowRadius:14,shadowOffset:{width:0,height:7}},flagImage:{width:'100%',height:'100%'},flagCaption:{color:'#f2d18a',fontSize:13,marginTop:8,textAlign:'center'},quranButton:{borderWidth:1,borderColor:'#d6b46a',backgroundColor:'#123653',borderRadius:12,paddingVertical:13,paddingHorizontal:18},quranButtonText:{color:'#f5d992',fontSize:14,fontWeight:'700',textAlign:'center'},copy:{alignItems:'center',gap:12,minHeight:115,justifyContent:'center'},heading:{fontSize:18,fontWeight:'700',color:'#fff',textAlign:'center',lineHeight:30},message:{fontSize:15,color:'#d4e2f0',textAlign:'center',lineHeight:25},ltr:{writingDirection:'ltr'},start:{backgroundColor:'#d5b66c',paddingHorizontal:24,paddingVertical:15,borderRadius:12},startText:{color:'#082543',fontWeight:'800',fontSize:15,textAlign:'center'},playing:{flexDirection:'row',alignItems:'center',gap:10,padding:12},playingText:{color:'#e4edf7',fontSize:12},controls:{flexDirection:'row',gap:14},control:{borderWidth:1,borderColor:'#5c7897',borderRadius:10,paddingHorizontal:17,paddingVertical:10},controlText:{color:'#d7e5f4',fontSize:12},foot:{color:'#829db9',fontSize:10,textAlign:'center',marginBottom:5}});
