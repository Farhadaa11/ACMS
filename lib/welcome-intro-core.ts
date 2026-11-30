// Welcome-intro sequence controller (no React / DOM dependency so it can be unit-tested).
// Order is fixed: Dari (fa) -> Pashto (ps) -> English (en). Only one language is active
// and only one audio element is ever playing. Advancement is driven by the real `ended`
// event; timers are used only as safety nets (load timeout, stall watchdog, silent fallback).

export type IntroLang = 'fa' | 'ps' | 'en';

export type IntroStep = {
  lang: IntroLang;
  dir: 'rtl' | 'ltr';
  htmlLang: string;
  /** First sentence: rendered as heading. */
  heading: string;
  /** Second sentence: rendered as message. */
  message: string;
  /** Local, pre-generated audio file (never a runtime TTS API). */
  audio: string;
};

// The text below is the single source of truth: the same strings must be used to generate the audio.
export const INTRO_STEPS: readonly IntroStep[] = [
  {
    lang: 'fa', dir: 'rtl', htmlLang: 'fa-AF',
    heading: 'خوش آمدید به خدمات کنسولی آنلاین سفارت امارت اسلامی افغانستان.',
    message: 'لطفاً اطلاعات خود را با دقت و به‌صورت صحیح وارد نمایید.',
    audio: '/audio/welcome-fa.mp3',
  },
  {
    lang: 'ps', dir: 'rtl', htmlLang: 'ps-AF',
    heading: 'د افغانستان اسلامي امارت سفارت د انلاین قونسلي خدمتونو ته ښه راغلاست.',
    message: 'مهرباني وکړئ خپل معلومات په دقت او سم ډول داخل کړئ.',
    audio: '/audio/welcome-ps.mp3',
  },
  {
    lang: 'en', dir: 'ltr', htmlLang: 'en',
    heading: 'Welcome to the Online Consular Services of the Embassy of the Islamic Emirate of Afghanistan.',
    message: 'Please enter your information carefully and accurately.',
    audio: '/audio/welcome-en.mp3',
  },
];

/** Quran verse shown at the top of the welcome screen (cooperation in good: Al-Ma'idah 5:2, first clause).
 *  Arabic text is fixed; the translation and reference follow the language of the active step.
 *  The Pashto line should be reviewed by a native speaker (like the audio files, see public/audio/README.md). */
export const WELCOME_VERSE = {
  ar: 'وَتَعَاوَنُوا عَلَى الْبِرِّ وَالتَّقْوَىٰ',
  ref: { fa: 'سورهٔ مائده، آیهٔ ۲', ps: 'د المائده سورت، ۲ آیت', en: 'Surah Al-Ma\u2019idah, 5:2' },
  tr: {
    fa: 'و در نیکوکاری و پرهیزگاری با یکدیگر همکاری کنید.',
    ps: 'او په نیکۍ او پرهېزګارۍ کې یو له بل سره همکاري وکړئ.',
    en: 'And cooperate in righteousness and piety.',
  },
} as const;

/** Exact script for a step as it must be spoken (heading + message). */
export const spokenText = (s: IntroStep) => `${s.heading}\n\n${s.message}`;

export type IntroPhase = 'idle' | 'loading' | 'blocked' | 'playing' | 'leaving' | 'done';
export type AudioStatus = 'pending' | 'ok' | 'failed';
export type IntroEnd = 'completed' | 'skipped';

export type IntroState = {
  phase: IntroPhase;
  index: number;
  step: IntroStep;
  audio: AudioStatus;
  muted: boolean;
  /** 0..1 progress over the whole sequence (steps completed + fraction of current). */
  progress: number;
};

export interface AudioLike {
  muted: boolean;
  preload: string;
  currentTime: number;
  readonly duration: number;
  play(): Promise<void> | void;
  pause(): void;
  load?(): void;
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
}

export type IntroDeps = {
  createAudio: (src: string) => AudioLike;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (h: unknown) => void;
};

export type IntroTimings = {
  fadeMs: number;          // fade-out time between languages
  loadTimeoutMs: number;   // audio must start within this time, else silent fallback
  stallGraceMs: number;    // extra time allowed beyond audio duration before forcing advance
  maxStepMs: number;       // absolute cap when duration is unknown
  minSilentMs: number;     // minimum reading time in silent fallback
  perCharMs: number;       // reading time per character in silent fallback
};

export const DEFAULT_TIMINGS: IntroTimings = {
  fadeMs: 800, loadTimeoutMs: 7000, stallGraceMs: 4000, maxStepMs: 45000, minSilentMs: 4500, perCharMs: 75,
};

export const silentDurationMs = (s: IntroStep, t: IntroTimings = DEFAULT_TIMINGS) =>
  Math.max(t.minSilentMs, (s.heading.length + s.message.length) * t.perCharMs);

const isAutoplayBlock = (e: unknown) =>
  !!e && typeof e === 'object' && (e as { name?: string }).name === 'NotAllowedError';

export class IntroController {
  private state: IntroState;
  private audio: AudioLike | null = null;
  private cleanup: (() => void) | null = null;
  private timers: unknown[] = [];
  private token = 0;
  private finished = false;
  private muted = false;

  constructor(
    private readonly steps: readonly IntroStep[],
    private readonly deps: IntroDeps,
    private readonly onChange: (s: IntroState) => void,
    private readonly onFinish: (why: IntroEnd) => void,
    private readonly timings: IntroTimings = DEFAULT_TIMINGS,
  ) {
    this.state = { phase: 'idle', index: 0, step: steps[0], audio: 'pending', muted: false, progress: 0 };
  }

  getState() { return this.state; }

  /** Begin (or retry after a user gesture when autoplay was blocked). */
  start() {
    if (this.finished) return;
    if (this.state.phase === 'blocked') { this.playStep(this.state.index, true); return; }
    if (this.state.phase !== 'idle') return;
    this.playStep(0, false);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.audio) this.audio.muted = m;
    this.emit({ muted: m });
  }

  skip() { this.end('skipped'); }

  destroy() { this.finished = true; this.token++; this.teardownAudio(); this.clearTimers(); }

  // ---- internals ----
  private emit(p: Partial<IntroState>) {
    this.state = { ...this.state, ...p };
    this.onChange(this.state);
  }

  private clearTimers() { for (const h of this.timers) this.deps.clearTimer(h); this.timers = []; }
  private timer(fn: () => void, ms: number) { const h = this.deps.setTimer(fn, ms); this.timers.push(h); return h; }

  private teardownAudio() {
    this.cleanup?.(); this.cleanup = null;
    if (this.audio) { try { this.audio.pause(); } catch { /* ignore */ } this.audio = null; }
  }

  private end(why: IntroEnd) {
    if (this.finished) return;
    this.finished = true; this.token++; this.teardownAudio(); this.clearTimers();
    this.emit({ phase: 'done', progress: 1 });
    this.onFinish(why);
  }

  private playStep(index: number, afterGesture: boolean) {
    if (this.finished) return;
    const my = ++this.token;
    this.teardownAudio(); this.clearTimers(); // guarantees a single audio at a time
    const step = this.steps[index];
    this.emit({ phase: 'loading', index, step, audio: 'pending', progress: index / this.steps.length });

    let a: AudioLike;
    try { a = this.deps.createAudio(step.audio); } catch { this.silent(my, index); return; }
    this.audio = a; a.preload = 'auto'; a.muted = this.muted;

    const fail = () => { if (my === this.token) { this.silent(my, index); } };
    const ended = () => { if (my === this.token) this.advance(my, index); };
    const meta = () => {
      if (my !== this.token) return;
      const d = a.duration;
      if (isFinite(d) && d > 0) this.rearmWatchdog(my, index, d * 1000 + this.timings.stallGraceMs);
    };
    a.addEventListener('ended', ended);
    a.addEventListener('error', fail);
    a.addEventListener('loadedmetadata', meta);
    this.cleanup = () => {
      a.removeEventListener('ended', ended); a.removeEventListener('error', fail); a.removeEventListener('loadedmetadata', meta);
    };

    // Safety nets: playback must start in time; and must finish in a bounded time.
    this.timer(() => { if (my === this.token && this.state.phase === 'loading') fail(); }, this.timings.loadTimeoutMs);
    this.rearmWatchdog(my, index, this.timings.maxStepMs);

    let p: Promise<void> | void;
    try { p = a.play(); } catch (e) { this.onPlayError(e, my, index, afterGesture); return; }
    if (p && typeof (p as Promise<void>).then === 'function') {
      (p as Promise<void>).then(
        () => { if (my === this.token && this.state.audio !== 'failed') this.emit({ phase: 'playing', audio: 'ok' }); },
        (e) => this.onPlayError(e, my, index, afterGesture),
      );
    } else if (my === this.token) this.emit({ phase: 'playing', audio: 'ok' });
  }

  private watchdog: unknown = null;
  private rearmWatchdog(my: number, index: number, ms: number) {
    if (this.watchdog) this.deps.clearTimer(this.watchdog);
    this.watchdog = this.timer(() => { if (my === this.token && this.state.phase !== 'blocked') this.advance(my, index); }, ms);
  }

  private onPlayError(e: unknown, my: number, index: number, afterGesture: boolean) {
    if (my !== this.token) return;
    if (isAutoplayBlock(e) && !afterGesture) {
      // Wait for an explicit user gesture (Start button). Not a failure of the file itself.
      this.clearTimers(); this.teardownAudio();
      this.emit({ phase: 'blocked', audio: 'pending' });
      return;
    }
    this.silent(my, index);
  }

  /** Audio unavailable: show the text for a reading-time, silently, then continue. Never stuck. */
  private silent(my: number, index: number) {
    if (my !== this.token) return;
    this.teardownAudio(); this.clearTimers();
    this.emit({ phase: 'playing', audio: 'failed' });
    this.timer(() => { if (my === this.token) this.advance(my, index); }, silentDurationMs(this.steps[index], this.timings));
  }

  private advance(my: number, index: number) {
    if (my !== this.token || this.finished) return;
    this.token++; // invalidate events of the finished step
    const nextToken = this.token;
    this.teardownAudio(); this.clearTimers();
    this.emit({ phase: 'leaving', progress: (index + 1) / this.steps.length });
    this.timer(() => {
      if (nextToken !== this.token) return;
      if (index + 1 >= this.steps.length) this.end('completed');
      else this.playStep(index + 1, false);
    }, this.timings.fadeMs);
  }
}

export const INTRO_SESSION_KEY = 'acms_intro_done';
