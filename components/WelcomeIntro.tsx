'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import WavingFlag from '@/components/WavingFlag';
import { INTRO_SESSION_KEY } from '@/lib/welcome-intro-core';
import { useI18n } from '@/components/i18n/I18nProvider';

const INTRO_AUDIO_SRC = '/audio/acms_intro.mp3';
const LOGO_SRC = '/images/emblem.png';

type PlaybackState = 'ready' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';

export default function WelcomeIntro({ onFinish }: { onFinish?: (why: 'completed' | 'skipped') => void }) {
  const { t, lang, dir } = useI18n();
  const [gone, setGone] = useState(false);
  const [closing, setClosing] = useState(false);
  const [playback, setPlayback] = useState<PlaybackState>('ready');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [progress, setProgress] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [loading, setLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const detachRef = useRef<(() => void) | null>(null);
  const playBtnRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
  }, []);
  const cancelRAF = useCallback(() => {
    if (rafRef.current !== null) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
  }, []);

  const finish = useCallback((why: 'completed' | 'skipped') => {
    try { sessionStorage.setItem(INTRO_SESSION_KEY, '1'); } catch { /* storage may be unavailable */ }
    clearTimer();
    cancelRAF();
    audioRef.current?.pause();
    setClosing(true);
    window.setTimeout(() => setGone(true), 500);
    onFinish?.(why);
  }, [onFinish, clearTimer, cancelRAF]);

  // Already seen this session: skip directly to welcome.
  useEffect(() => {
    let seen = false;
    try { seen = !!sessionStorage.getItem(INTRO_SESSION_KEY); } catch { /* storage may be unavailable */ }
    if (seen) { finish('skipped'); return; }
    playBtnRef.current?.focus();
  }, [finish]);

  // Escape skips the intro at any time.
  useEffect(() => {
    if (gone) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish('skipped'); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gone, finish]);

  // Cleanup on unmount: stop audio, remove listeners, cancel timers/RAF.
  useEffect(() => () => {
    clearTimer();
    cancelRAF();
    detachRef.current?.(); detachRef.current = null;
    audioRef.current?.pause(); audioRef.current = null;
  }, [clearTimer, cancelRAF]);

  // Keep volume/muted in sync with the audio element.
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = volume;
    a.muted = muted;
  }, [volume, muted]);

  const ensureAudio = useCallback((): HTMLAudioElement | null => {
    if (audioRef.current) return audioRef.current;
    try {
      const a = new Audio(INTRO_AUDIO_SRC);
      a.preload = 'metadata';
      a.volume = volume;
      a.muted = muted;

      const onTimeUpdate = () => {
        setCurrentTime(a.currentTime);
        if (isFinite(a.duration) && a.duration > 0) {
          setDuration(a.duration);
          setProgress(Math.min(1, a.currentTime / a.duration));
        }
      };
      const onLoadedMetadata = () => {
        setDuration(a.duration);
        setLoading(false);
        if (isFinite(a.duration) && a.duration > 0) setProgress(Math.min(1, a.currentTime / a.duration));
      };
      const onLoadedData = () => { setLoading(false); };
      const onEnded = () => {
        setPlayback('ended');
        setProgress(1);
        cancelRAF();
      };
      const onError = () => {
        setPlayback('error');
        setAudioError(true);
        setLoading(false);
      };
      const onPlay = () => { setPlayback('playing'); setLoading(false); };
      const onPause = () => { setPlayback('paused'); cancelRAF(); };
      const onWaiting = () => { setLoading(true); };
      const onCanPlay = () => { setLoading(false); };

      a.addEventListener('timeupdate', onTimeUpdate);
      a.addEventListener('loadedmetadata', onLoadedMetadata);
      a.addEventListener('loadeddata', onLoadedData);
      a.addEventListener('ended', onEnded);
      a.addEventListener('error', onError);
      a.addEventListener('play', onPlay);
      a.addEventListener('pause', onPause);
      a.addEventListener('waiting', onWaiting);
      a.addEventListener('canplay', onCanPlay);

      detachRef.current = () => {
        a.removeEventListener('timeupdate', onTimeUpdate);
        a.removeEventListener('loadedmetadata', onLoadedMetadata);
        a.removeEventListener('loadeddata', onLoadedData);
        a.removeEventListener('ended', onEnded);
        a.removeEventListener('error', onError);
        a.removeEventListener('play', onPlay);
        a.removeEventListener('pause', onPause);
        a.removeEventListener('waiting', onWaiting);
        a.removeEventListener('canplay', onCanPlay);
      };
      audioRef.current = a;
      return a;
    } catch { setAudioError(true); return null; }
  }, [volume, muted, cancelRAF]);

  const formatTime = (sec: number) => {
    if (!isFinite(sec) || sec < 0) return '--:--';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const togglePlay = useCallback(async () => {
    const a = ensureAudio();
    if (!a) return;
    clearTimer();
    if (playback === 'playing') { a.pause(); return; }
    try {
      await a.play();
    } catch { setPlayback('error'); setAudioError(true); }
  }, [ensureAudio, playback, clearTimer]);

  const replay = useCallback(() => {
    const a = ensureAudio();
    if (!a) return;
    clearTimer();
    cancelRAF();
    a.currentTime = 0;
    setCurrentTime(0);
    setProgress(0);
    setPlayback('ready');
    setAudioError(false);
    void a.play();
  }, [ensureAudio, clearTimer, cancelRAF]);

  const seek = (value: number) => {
    const a = audioRef.current;
    if (!a || !isFinite(a.duration) || a.duration <= 0) return;
    a.currentTime = value * a.duration;
    setCurrentTime(a.currentTime);
    setProgress(value);
  };

  // RAF loop for smooth progress bar during playback.
  useEffect(() => {
    if (playback !== 'playing') return;
    const step = () => {
      const a = audioRef.current;
      if (a && playback === 'playing') {
        setCurrentTime(a.currentTime);
        if (isFinite(a.duration) && a.duration > 0) setProgress(Math.min(1, a.currentTime / a.duration));
        rafRef.current = requestAnimationFrame(step);
      }
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelRAF();
  }, [playback, cancelRAF]);

  if (gone) return null;

  const isRTL = dir === 'rtl';
  const verseAr = 'وَإِذَا حُيِّيتُم بِتَحِيَّةٍ فَحَيُّوا بِأَحْسَنَ مِنْهَا أَوْ رُدُّوهَا ۗ إِنَّ اللَّهَ كَانَ عَلَىٰ كُلِّ شَيْءٍ حَسِيبًا';

  return (
    <div className="premiumIntro" dir={dir} lang={lang}>
      <div className="premiumIntroBg" />

      <main className="premiumIntroMain">
        {/* 1. Animated Flag */}
        <section className="flagSection" aria-label="پرچم افغانستان">
          <WavingFlag width={360} src="/images/flag.svg" strength={1} />
        </section>

        {/* 2. Official ACMS Logo */}
        {/* 3. ACMS System Title */}
        <section className="brandSection">
          <Image src={LOGO_SRC} alt="ACMS" width={96} height={96} className="logoImg" priority />
          <div className="brandText">
            <div className="brandName">ACMS</div>
            <div className="brandSub">Afghanistan Consular Management System</div>
            <div className="brandDari">سامانه مدیریت خدمات کنسولی افغانستان</div>
          </div>
        </section>

        {/* 4. Quranic Verse (Surah An-Nisa, Ayah 86) */}
        <section className="quranSection" aria-label="آیه قرآنی">
          <blockquote className="quranAyah" lang="ar" dir="rtl">{verseAr}</blockquote>
          <div className="quranMeta">
            <span className="quranRefEn">Surah An-Nisa – Ayah 86</span>
            <span className="quranRefFa">سورهٔ نساء، آیهٔ ۸۶</span>
          </div>
        </section>

        {/* 5. Introduction Message */}
        <section className="introMessage" aria-label="معرفی سامانه">
          <h2 className="introHeading">معرفی سامانه ACMS</h2>
          <p className="introSub">سامانه مدیریت خدمات کنسولی افغانستان</p>
        </section>

        {/* 6. Audio Player */}
        <section className="audioSection" aria-label="پلیر صوتی">
          <div className="audioPlayer">
            <div className="audioHeader">
              <span className="audioTitle">معرفی سامانه ACMS</span>
              {loading && <span className="audioStatus">{t('بارگذاری...')}</span>}
              {audioError && <span className="audioStatus error">{t('خطا در بارگذاری فایل صوتی')}</span>}
            </div>

            <div className="audioControls">
              {!audioError && !loading ? (
                <div className="audioRow1">
                  <button
                    ref={playBtnRef}
                    type="button"
                    className={`audioBtn audioPlay ${playback === 'playing' ? 'playing' : ''}`}
                    aria-pressed={playback === 'playing'}
                    onClick={() => { void togglePlay(); }}
                  >
                    {playback === 'playing' ? '⏸' : '▶'}
                  </button>
                  <button type="button" className="audioBtn audioReplay" onClick={() => replay()} title={t('بازپخش')}>
                    ↻
                  </button>
                </div>
              ) : null}

              <div className="audioProgressWrap">
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={progress}
                  onChange={e => seek(parseFloat(e.target.value))}
                  className="audioProgressBar"
                  disabled={!isFinite(duration) || duration <= 0 || audioError || loading}
                  title={t('پیشرفت')}
                />
                <div className="audioTimes">
                  <span className="currentTime">{formatTime(currentTime)}</span>
                  <span className="separator">/</span>
                  <span className="totalDuration">{isFinite(duration) && duration > 0 ? formatTime(duration) : '--:--'}</span>
                </div>
              </div>

              <div className="audioRow2">
                <button type="button" className="audioBtn audioMute" aria-pressed={muted} onClick={() => setMuted(!muted)} title={muted ? t('واصدا') : t('خاموش')}>
                  {muted ? '🔇' : '🔊'}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  value={volume}
                  onChange={e => setVolume(parseFloat(e.target.value))}
                  className="audioVolumeBar"
                  title={t('صدا')}
                />
              </div>
            </div>

            {audioError && (
              <div className="audioError">
                {t('فایل صوتی در دسترس نیست. متن معرفی در دسترس است.')}
              </div>
            )}
          </div>
        </section>

        {/* 7. Continue / Skip */}
        <section className="navSection">
          <button type="button" className="navBtn navContinue" onClick={() => finish('completed')}>
            ادامه / Continue
          </button>
          <button type="button" className="navBtn navSkip" onClick={() => finish('skipped')}>
            رد کردن / Skip
          </button>
        </section>
      </main>
    </div>
  );
}
