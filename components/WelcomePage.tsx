'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import WavingFlag from '@/components/WavingFlag';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/components/i18n/I18nProvider';

const WELCOME_SESSION_KEY = 'acms_welcome_done';

type WelcomeLang = 'fa' | 'ps' | 'en';

const WELCOME_STEPS: readonly { lang: WelcomeLang; dir: 'rtl' | 'ltr'; heading: string; message: string; audio: string }[] = [
  {
    lang: 'fa', dir: 'rtl',
    heading: 'خوش آمدید به سامانه مدیریت خدمات کنسولی افغانستان',
    message: 'لطفاً زبان خود را انتخاب کنید و برای ادامه به سامانه وارد شوید.',
    audio: '/audio/welcome-fa.mp3',
  },
  {
    lang: 'ps', dir: 'rtl',
    heading: 'د افغانستان اسلامي امارت د قونسلي خدمتونو ته ښه راغلاست',
    message: 'مهرباني وکړئ خپل ژبه چیتا کول او ورته کول.',
    audio: '/audio/welcome-ps.mp3',
  },
  {
    lang: 'en', dir: 'ltr',
    heading: 'Welcome to the Afghan Consular Management System',
    message: 'Please select your language and continue to the system.',
    audio: '/audio/welcome-en.mp3',
  },
];

const QURAN_VERSE_AR = 'وَإِذَا حُيِّيتُم بِتَحِيَّةٍ فَحَيُّوا بِأَحْسَنَ مِنْهَا أَوْ رُدُّوهَا ۗ إِنَّ اللَّهَ كَانَ عَلَىٰ كُلِّ شَيْءٍ حَسِيبًا';
const QURAN_REF: Record<WelcomeLang, string> = { fa: 'سورهٔ نساء، آیهٔ ۸۶', ps: 'د نساء سورت، ۸۶ آیت', en: 'Surah An-Nisa, 4:86' };
const QURAN_TR: Record<WelcomeLang, string> = {
  fa: 'و وقتی به شما سلام می‌کنند، بهتر از آن پاسخ دهید یا به آن بازگردانید. خدا بر همه چیز نظارت دارد.',
  ps: 'په هر حالې که ستاسو سلام وړونکي کوي، بهتر یا متبادل له hypoxia وړاندې کول يا بره options ورکول. الله له كل شي approval کوي.',
  en: 'And when you are greeted with a greeting, greet with a better one or return it. Indeed, Allah is ever, over all things, an Accountable.',
} as const;

type PlaybackState = 'idle' | 'playing' | 'paused' | 'ended' | 'error';

export default function WelcomePage({ onContinue }: { onContinue?: () => void }) {
  const { t, dir } = useI18n();
  const router = useRouter();
  const [stepIndex, setStepIndex] = useState(0);
  const [playback, setPlayback] = useState<PlaybackState>('idle');
  const [started, setStarted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ensureAudioRef = useRef<(() => HTMLAudioElement | null) | null>(null);
  const togglePlayRef = useRef<(() => void) | null>(null);

  const step = WELCOME_STEPS[stepIndex];
  const isLast = stepIndex === WELCOME_STEPS.length - 1;

  const langRef = useRef(step.lang);

  const clearTimer = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
  }, []);

  const cleanup = useCallback(() => {
    clearTimer();
    audioRef.current?.pause();
    audioRef.current = null;
  }, [clearTimer]);

  useEffect(() => { return () => cleanup(); }, [cleanup]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = volume;
    a.muted = muted;
  }, [volume, muted]);

  const onEnded = useCallback(() => {
    setPlayback('ended');
    if (stepIndex + 1 < WELCOME_STEPS.length) {
      timerRef.current = setTimeout(() => {
        clearTimer();
        setStepIndex(i => i + 1);
        setPlayback('idle');
        setTimeout(() => {
          const a = ensureAudioRef.current?.();
          if (a) {
            a.currentTime = 0;
            void a.play().then(() => setPlayback('playing')).catch(() => setPlayback('idle'));
          }
        }, 500);
      }, 1500);
    }
  }, [stepIndex, clearTimer]);

  const onError = useCallback(() => {
    setPlayback('error');
    setAudioError(true);
  }, []);

  const ensureAudio = useCallback((): HTMLAudioElement | null => {
    if (audioRef.current && langRef.current === step.lang) return audioRef.current;
    const old = audioRef.current;
    if (old) {
      old.pause();
      old.removeEventListener('ended', onEnded);
      old.removeEventListener('error', onError);
    }
    audioRef.current = null;
    try {
      const a = new Audio(step.audio);
      a.preload = 'auto';
      a.volume = volume;
      a.muted = muted;
      a.addEventListener('ended', onEnded);
      a.addEventListener('error', onError);
      audioRef.current = a;
      langRef.current = step.lang;
      setAudioError(false);
      return a;
    } catch { setAudioError(true); return null; }
  }, [step.lang, step.audio, volume, muted, onEnded, onError]);
  ensureAudioRef.current = ensureAudio;

  const togglePlayImpl = async () => {
    const a = ensureAudio();
    if (!a) return;
    clearTimer();
    if (playback === 'playing') { a.pause(); setPlayback('paused'); return; }
    try {
      if (playback === 'ended' || playback === 'idle') {
        a.currentTime = 0;
      }
      await a.play();
      setStarted(true);
      setAudioError(false);
      setPlayback('playing');
    } catch { setPlayback('idle'); }
  };
  togglePlayRef.current = togglePlayImpl;

  const togglePlay = useCallback(() => { void togglePlayRef.current?.(); }, []);

  const nextStep = useCallback(() => {
    clearTimer();
    if (stepIndex + 1 < WELCOME_STEPS.length) {
      setStepIndex(i => i + 1);
      setPlayback('idle');
    }
  }, [stepIndex, clearTimer]);

  const selectStep = useCallback((idx: number) => {
    clearTimer();
    setStepIndex(idx);
    setPlayback('idle');
    setStarted(false);
  }, [clearTimer]);

  const finishWelcome = useCallback(() => {
    cleanup();
    try { sessionStorage.setItem(WELCOME_SESSION_KEY, '1'); } catch {}
    router.push('/');
  }, [cleanup, router]);

  // Attempt autoplay on mount; browsers may block it, user can press Start.
  useEffect(() => {
    void togglePlayRef.current?.();
  }, []);

  // Auto-navigate home when the final language audio ends.
  useEffect(() => {
    if (playback === 'ended' && isLast) {
      const timer = setTimeout(() => finishWelcome(), 1000);
      return () => clearTimeout(timer);
    }
  }, [playback, isLast, finishWelcome]);

  const playLabel = playback === 'playing' ? t('توقف پخش') : playback === 'paused' ? t('ادامه پخش') : t('پخش');

  return (
    <div className="welcomePage" role="region" aria-label={t('صفحهٔ خوش‌آمدگویی')}>
      <header className="welcomeHeader">
        <div className="welcomeBrand">
          <Image src="/images/emblem.png" alt={t('نشان')} width={72} height={72} className="welcomeLogo" />
          <div>
            <span className="welcomeBrandName">ACMS</span>
            <span className="welcomeBrandSub">سامانه مدیریت خدمات کنسولی افغانستان</span>
          </div>
        </div>
      </header>

      <main className="welcomeMain">
        <section className="welcomeFlagSection">
          <WavingFlag width={340} src="/images/flag.svg" strength={1} />
        </section>

        <section className="welcomeVerse">
          <blockquote className="welcomeAyah" lang="ar" dir="rtl">{'\uFD3F'}{QURAN_VERSE_AR}{'\uFD3E'}</blockquote>
          <div className="welcomeVerseMeta">
            <span className="welcomeVerseRef">{QURAN_REF[step.lang]}</span>
            <span className="welcomeVerseTr">{QURAN_TR[step.lang]}</span>
          </div>
        </section>

        <section className="welcomeMessage" lang={step.lang === 'en' ? 'en' : 'fa-AF'} dir={step.dir}>
          <h1 className="welcomeHeading">{step.heading}</h1>
          <p className="welcomeMsg">{step.message}</p>
        </section>

        <section className="welcomeAudio">
          <div className="welcomeControls">
            {!started && (
              <button type="button" className="welcomeBtn welcomeStart" onClick={() => { setStarted(true); void togglePlay(); }}>
                {t('شروع')}
              </button>
            )}
            {started && (
              <>
                <button
                  type="button" className="welcomeBtn welcomePlay"
                  aria-pressed={playback === 'playing'} onClick={() => void togglePlay()}
                >
                  {playLabel}
                </button>
                <button type="button" className="welcomeBtn welcomeReplay" onClick={() => { const a=ensureAudio(); if(a){a.currentTime=0;setPlayback('playing');} }} title={t('بازپخش')}>
                  ↻
                </button>
                <button type="button" className="welcomeBtn welcomeMute" aria-pressed={muted} onClick={() => setMuted(!muted)} title={muted ? t('واصدا') : t('خاموش')}>
                  {muted ? '🔇' : '🔊'}
                </button>
                <input type="range" min="0" max="1" step="0.1" value={volume} onChange={e => setVolume(parseFloat(e.target.value))} className="welcomeVol" title={t('صدا')} />
                {!isLast && (
                  <button type="button" className="welcomeBtn welcomeNext" onClick={nextStep}>
                    {t('بعدی')}
                  </button>
                )}
                {audioError && <span className="welcomeAudioError">{t('فایل صوت در دسترس نیست.')}</span>}
              </>
            )}
            <button type="button" className="welcomeBtn welcomeSkip" onClick={finishWelcome} title={t('رد کردن / Skip')}>
              {t('رد کردن')} / Skip
            </button>
          </div>

          <div className="welcomeLangs">
            {WELCOME_STEPS.map((s, i) => (
              <button
                key={s.lang}
                type="button"
                className={`welcomeLang ${i === stepIndex ? 'welcomeLangActive' : ''}`}
                onClick={() => selectStep(i)}
                aria-pressed={i === stepIndex}
              >
                {s.lang === 'fa' ? t('دری') : s.lang === 'ps' ? t('پښتو') : 'English'}
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
