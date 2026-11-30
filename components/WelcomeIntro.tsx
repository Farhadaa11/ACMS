'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  INTRO_SESSION_KEY, INTRO_STEPS, WELCOME_VERSE, IntroController, type IntroState, type IntroEnd,
} from '@/lib/welcome-intro-core';
import { startFlagGL, webglSupported, type FlagGL } from '@/lib/welcome-flag-gl';

const FLAG_SRC = '/images/flag.svg';

const LABELS = {
  fa: { skip: 'رد کردن', mute: 'بی‌صدا', unmute: 'پخش صدا', start: 'شروع', region: 'پیام خوش‌آمدگویی', lang: 'دری' },
  ps: { skip: 'پریښودل', mute: 'غږ بند', unmute: 'غږ پیل', start: 'پیل', region: 'ښه راغلاست پیغام', lang: 'پښتو' },
  en: { skip: 'Skip intro', mute: 'Mute', unmute: 'Unmute', start: 'Start', region: 'Welcome message', lang: 'English' },
} as const;

type Visual = 'webgl' | 'static';

export default function WelcomeIntro({ onFinish }: { onFinish?: (why: IntroEnd) => void }) {
  const [gone, setGone] = useState(false);
  const [closing, setClosing] = useState(false);
  const [st, setSt] = useState<IntroState>({
    phase: 'idle', index: 0, step: INTRO_STEPS[0], audio: 'pending', muted: false, progress: 0,
  });
  const [visual, setVisual] = useState<Visual>('static');
  const [flagReady, setFlagReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const ctrl = useRef<IntroController | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const quranAudio = useRef<HTMLAudioElement | null>(null);
  const [quranPlaying, setQuranPlaying] = useState(false);
  const QURAN_AUDIO_URL = 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/671.mp3';

  useEffect(() => {
    const audio = new Audio(QURAN_AUDIO_URL); audio.preload = 'none'; quranAudio.current = audio;
    const ended = () => setQuranPlaying(false); const failed = () => setQuranPlaying(false);
    audio.addEventListener('ended', ended); audio.addEventListener('error', failed);
    return () => { audio.pause(); audio.removeAttribute('src'); audio.load(); audio.removeEventListener('ended', ended); audio.removeEventListener('error', failed); quranAudio.current = null; };
  }, []);

  const toggleQuran = useCallback(async () => {
    const audio = quranAudio.current; if (!audio) return;
    if (!audio.paused) { audio.pause(); setQuranPlaying(false); return; }
    try { await audio.play(); setQuranPlaying(true); } catch { setQuranPlaying(false); }
  }, []);

  const finish = useCallback((why: IntroEnd) => {
    try { sessionStorage.setItem(INTRO_SESSION_KEY, '1'); } catch { /* storage may be unavailable */ }
    quranAudio.current?.pause(); setQuranPlaying(false);
    setClosing(true);
    setTimeout(() => setGone(true), 700);
    onFinish?.(why);
  }, [onFinish]);

  // Already seen in this browser session (e.g. page refresh): go straight to the normal entry page.
  useEffect(() => {
    try { if (sessionStorage.getItem(INTRO_SESSION_KEY)) setGone(true); } catch { /* noop */ }
  }, []);

  // Sequence controller
  useEffect(() => {
    if (gone) return;
    try { if (sessionStorage.getItem(INTRO_SESSION_KEY)) return; } catch { /* noop */ }
    // Preload all three audio files (browser cache serves the controller's per-step elements).
    const warm = INTRO_STEPS.map((s) => { try { const a = new Audio(); a.preload = 'auto'; a.src = s.audio; a.load(); return a; } catch { return null; } });
    const c = new IntroController(
      INTRO_STEPS,
      {
        createAudio: (src) => new Audio(src),
        setTimer: (fn, ms) => window.setTimeout(fn, ms),
        clearTimer: (h) => window.clearTimeout(h as number),
      },
      setSt,
      finish,
    );
    ctrl.current = c;
    c.start();
    return () => {
      c.destroy(); ctrl.current = null;
      warm.forEach((a) => { if (a) { try { a.removeAttribute('src'); a.load(); } catch { /* noop */ } } });
    };
  }, [gone, finish]);

  // Flag renderer: WebGL when available and motion is allowed; otherwise a static image.
  useEffect(() => {
    if (gone) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !webglSupported() || !canvasRef.current) { setVisual('static'); return; }
    const small = Math.min(window.innerWidth, window.innerHeight) < 700 || (navigator.hardwareConcurrency || 4) <= 4;
    const gl: FlagGL | null = startFlagGL({
      canvas: canvasRef.current, textureUrl: FLAG_SRC, lowPower: small,
      getBand: () => {
        const c = canvasRef.current, g = stageRef.current; if (!c || !g) return null;
        const cr = c.getBoundingClientRect(), gr = g.getBoundingClientRect();
        return { top: gr.top - cr.top, bottom: gr.bottom - cr.top };
      },
      onReady: () => { setVisual('webgl'); setFlagReady(true); },
      onFail: () => { setVisual('static'); },
    });
    if (!gl) { setVisual('static'); return; }
    return () => gl.destroy();
  }, [gone]);

  // Keyboard: Escape skips; focus the Start button when autoplay is blocked.
  useEffect(() => {
    if (gone) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') ctrl.current?.skip(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [gone]);
  useEffect(() => { if (st.phase === 'blocked') startRef.current?.focus(); }, [st.phase]);

  // Autoplay with sound is first attempted immediately. Browsers may refuse it until the visitor has interacted
  // with the page; in that case the first tap / click / key press ANYWHERE starts the voice (no need to find the button).
  useEffect(() => {
    if (st.phase !== 'blocked') return;
    const go = (e: Event) => {
      if (e instanceof KeyboardEvent && (e.key === 'Escape' || e.key === 'Tab')) return;
      const el = e.target instanceof Element ? e.target.closest('button') : null;
      if (el && !el.classList.contains('wiStart')) return; // Mute / Skip keep their own meaning
      ctrl.current?.start();
    };
    const evs = ['pointerdown', 'touchend', 'keydown'] as const;
    evs.forEach((n) => window.addEventListener(n, go, { once: true, passive: true }));
    return () => evs.forEach((n) => window.removeEventListener(n, go));
  }, [st.phase]);

  if (gone) return null;

  const L = LABELS[st.step.lang];
  const blocked = st.phase === 'blocked';
  const leaving = st.phase === 'leaving' || st.phase === 'done';

  return (
    <div className={'wi' + (closing ? ' wiOut' : '')} role="dialog" aria-modal="true" aria-label={LABELS.fa.region + ' / ' + LABELS.en.region}>
      <div className="wiSky" aria-hidden="true" />
      <div className="wiGlow" aria-hidden="true" />
      <canvas ref={canvasRef} className={'wiCanvas' + (visual === 'webgl' && flagReady ? ' on' : '')} aria-hidden="true" />
      <div className="wiShade" aria-hidden="true" />

      <div className="wiTop">
        <Image src="/images/emblem.png" alt="" width={44} height={44} className="wiEmblem" />
        <span className="wiBrand">ACMS</span>
      </div>

      <figure className="wiVerse" aria-label={WELCOME_VERSE.ref.fa}>
        <blockquote className="wiAyah" lang="ar" dir="rtl">{'\uFD3F'}{WELCOME_VERSE.ar}{'\uFD3E'}</blockquote>
        <figcaption key={st.step.lang} className="wiAyahTr" lang={st.step.htmlLang} dir={st.step.dir}>
          <span>{WELCOME_VERSE.tr[st.step.lang]}</span>
          <small>{WELCOME_VERSE.ref[st.step.lang]}</small>
        </figcaption>
      </figure>

      <div ref={stageRef} className="wiStage" aria-hidden="true">
        {visual === 'static' && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="wiStatic" src={FLAG_SRC} alt="" aria-hidden="true" />
        )}
      </div>

      <div className="wiBody">
        <div
          key={st.step.lang}
          className={'wiText' + (leaving ? ' wiLeave' : '')}
          lang={st.step.htmlLang}
          dir={st.step.dir}
          role="region"
          aria-label={L.region}
          aria-live="polite"
          data-lang={st.step.lang}
        >
          <h2 className="wiHead">{st.step.heading}</h2>
          <p className="wiMsg">{st.step.message}</p>
        </div>
      </div>

      <div className="wiFoot">
        {blocked && (
          <button ref={startRef} type="button" className="wiStart" onClick={() => ctrl.current?.start()}>
            شروع / Start
          </button>
        )}
        {blocked && <p className="wiNote" lang="en" dir="ltr">Tap anywhere to start the voice · برای پخش صدا هر جا را لمس کنید</p>}
        <div className="wiMeta">
          <div className="wiDots" aria-hidden="true">
            {INTRO_STEPS.map((s, i) => <i key={s.lang} className={i === st.index ? 'on' : i < st.index ? 'past' : ''} />)}
          </div>
          <div className="wiBar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(st.progress * 100)} aria-label="progress">
            <i style={{ width: Math.round(st.progress * 100) + '%' }} />
          </div>
        </div>
        <button type="button" className="wiQuranBtn" onClick={toggleQuran} aria-pressed={quranPlaying}>{quranPlaying ? 'توقف تلاوت قرآن' : 'پخش تلاوت قرآن · المائده ۵:۲'}</button>
        <div className="wiCtl">
          <button type="button" className="wiBtn" aria-pressed={st.muted} onClick={() => ctrl.current?.setMuted(!st.muted)}>
            {st.muted ? L.unmute : L.mute}
          </button>
          <button ref={skipRef} type="button" className="wiBtn" onClick={() => ctrl.current?.skip()}>
            {L.skip}
          </button>
        </div>
        {st.audio === 'failed' && <p className="wiNote" lang="en" dir="ltr">Audio unavailable. Showing text only.</p>}
      </div>
    </div>
  );
}
