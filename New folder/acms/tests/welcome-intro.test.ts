import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  INTRO_STEPS, IntroController, silentDurationMs, DEFAULT_TIMINGS,
  type AudioLike, type IntroState, type IntroEnd,
} from '../lib/welcome-intro-core';

// ---- fakes ----
class FakeAudio implements AudioLike {
  muted = false; preload = ''; currentTime = 0; duration = NaN; paused = true;
  private L: Record<string, Array<() => void>> = {};
  constructor(public src: string, public mode: 'ok' | 'blocked' | 'reject' | 'error' | 'hang' = 'ok') {}
  play() {
    FakeAudio.playing.add(this); FakeAudio.maxConcurrent = Math.max(FakeAudio.maxConcurrent, FakeAudio.playing.size);
    if (this.mode === 'blocked') { FakeAudio.playing.delete(this); return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })); }
    if (this.mode === 'reject') { FakeAudio.playing.delete(this); return Promise.reject(new Error('NotSupportedError')); }
    if (this.mode === 'error') { Promise.resolve().then(() => this.emit('error')); return Promise.resolve(); }
    return Promise.resolve();
  }
  pause() { FakeAudio.playing.delete(this); }
  addEventListener(t: string, fn: () => void) { (this.L[t] ||= []).push(fn); }
  removeEventListener(t: string, fn: () => void) { this.L[t] = (this.L[t] || []).filter((x) => x !== fn); }
  emit(t: string) { for (const f of [...(this.L[t] || [])]) f(); }
  listeners(t: string) { return (this.L[t] || []).length; }
  static playing = new Set<FakeAudio>(); static maxConcurrent = 0;
}

function harness(modeFor: (src: string, n: number) => FakeAudio['mode'] = () => 'ok') {
  FakeAudio.playing.clear(); FakeAudio.maxConcurrent = 0;
  let now = 0; let seq = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const audios: FakeAudio[] = []; const states: IntroState[] = []; let ended: IntroEnd | null = null;
  const c = new IntroController(INTRO_STEPS, {
    createAudio: (src) => { const a = new FakeAudio(src, modeFor(src, audios.length)); audios.push(a); return a; },
    setTimer: (fn, ms) => { const id = ++seq; timers.set(id, { at: now + ms, fn }); return id; },
    clearTimer: (h) => { timers.delete(h as number); },
  }, (s) => states.push(s), (w) => { ended = w; });
  const tick = async (ms = 0) => {
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    const target = now + ms;
    for (;;) {
      const next = [...timers.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break; now = next[1].at; timers.delete(next[0]); next[1].fn();
      await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    }
    now = target;
  };
  const last = () => audios[audios.length - 1];
  return { c, audios, states, tick, last, timers, get ended() { return ended; }, st: () => c.getState() };
}

// ---- content ----
test('steps: Dari -> Pashto -> English, exact required text, correct direction', () => {
  assert.deepEqual(INTRO_STEPS.map((s) => s.lang), ['fa', 'ps', 'en']);
  assert.deepEqual(INTRO_STEPS.map((s) => s.dir), ['rtl', 'rtl', 'ltr']);
  assert.equal(INTRO_STEPS[0].heading, 'خوش آمدید به خدمات کنسولی آنلاین سفارت امارت اسلامی افغانستان.');
  assert.equal(INTRO_STEPS[0].message, 'لطفاً اطلاعات خود را با دقت و به‌صورت صحیح وارد نمایید.');
  assert.equal(INTRO_STEPS[1].heading, 'د افغانستان اسلامي امارت سفارت د انلاین قونسلي خدمتونو ته ښه راغلاست.');
  assert.equal(INTRO_STEPS[1].message, 'مهرباني وکړئ خپل معلومات په دقت او سم ډول داخل کړئ.');
  assert.equal(INTRO_STEPS[2].heading, 'Welcome to the Online Consular Services of the Embassy of the Islamic Emirate of Afghanistan.');
  assert.equal(INTRO_STEPS[2].message, 'Please enter your information carefully and accurately.');
  assert.deepEqual(INTRO_STEPS.map((s) => s.audio), ['/audio/welcome-fa.mp3', '/audio/welcome-ps.mp3', '/audio/welcome-en.mp3']);
});

// ---- sequence ----
test('full sequence is driven by audio `ended`, one language at a time, then completes', async () => {
  const h = harness(); h.c.start(); await h.tick();
  assert.equal(h.st().step.lang, 'fa'); assert.equal(h.st().phase, 'playing'); assert.equal(h.last().src, '/audio/welcome-fa.mp3');
  // no timer-based advance while audio is still playing (well before the watchdog)
  await h.tick(20000); assert.equal(h.st().step.lang, 'fa'); assert.equal(h.audios.length, 1);
  h.last().emit('ended'); await h.tick();
  assert.equal(h.st().phase, 'leaving'); assert.equal(h.st().step.lang, 'fa'); // fa text still shown while fading out
  await h.tick(DEFAULT_TIMINGS.fadeMs); await h.tick();
  assert.equal(h.st().step.lang, 'ps'); assert.equal(h.last().src, '/audio/welcome-ps.mp3'); assert.equal(h.st().phase, 'playing');
  h.last().emit('ended'); await h.tick(DEFAULT_TIMINGS.fadeMs); await h.tick();
  assert.equal(h.st().step.lang, 'en'); assert.equal(h.last().src, '/audio/welcome-en.mp3');
  assert.equal(h.ended, null);
  h.last().emit('ended'); await h.tick(DEFAULT_TIMINGS.fadeMs); await h.tick();
  assert.equal(h.ended, 'completed'); assert.equal(h.st().phase, 'done');
  assert.equal(FakeAudio.maxConcurrent, 1, 'never two audios at once');
  assert.equal(h.audios.length, 3);
  // only ever one language shown per state
  assert.deepEqual([...new Set(h.states.map((s) => s.step.lang))], ['fa', 'ps', 'en']);
});

test('stale `ended` from a previous step cannot skip a language', async () => {
  const h = harness(); h.c.start(); await h.tick();
  const fa = h.last(); fa.emit('ended'); await h.tick(DEFAULT_TIMINGS.fadeMs); await h.tick();
  fa.emit('ended'); await h.tick();
  assert.equal(h.st().step.lang, 'ps'); assert.equal(h.audios.length, 2);
});

test('mute applies to current and following audio and does not change timing', async () => {
  const h = harness(); h.c.start(); await h.tick();
  h.c.setMuted(true); assert.equal(h.last().muted, true); assert.equal(h.st().muted, true);
  h.last().emit('ended'); await h.tick(DEFAULT_TIMINGS.fadeMs); await h.tick();
  assert.equal(h.st().step.lang, 'ps'); assert.equal(h.last().muted, true);
  h.c.setMuted(false); assert.equal(h.last().muted, false);
});

test('skip ends immediately, stops audio, reports skipped', async () => {
  const h = harness(); h.c.start(); await h.tick();
  h.c.skip(); await h.tick();
  assert.equal(h.ended, 'skipped'); assert.equal(FakeAudio.playing.size, 0);
  assert.equal(h.last().listeners('ended'), 0);
  h.last().emit('ended'); await h.tick(10000); assert.equal(h.ended, 'skipped');
});

test('autoplay blocked -> blocked phase; Start resumes the whole sequence', async () => {
  let first = true;
  const h = harness(() => { if (first) { first = false; return 'blocked'; } return 'ok'; });
  h.c.start(); await h.tick();
  assert.equal(h.st().phase, 'blocked'); assert.equal(h.st().step.lang, 'fa');
  await h.tick(60000); assert.equal(h.st().phase, 'blocked', 'must wait for the user, not time out');
  h.c.start(); await h.tick(); // user gesture
  assert.equal(h.st().phase, 'playing'); assert.equal(h.st().audio, 'ok');
  h.last().emit('ended'); await h.tick(DEFAULT_TIMINGS.fadeMs); await h.tick();
  assert.equal(h.st().step.lang, 'ps');
});

test('browser still blocks after Start: that step goes text-only, later steps re-offer Start, Skip always works', async () => {
  const h = harness(() => 'blocked'); h.c.start(); await h.tick(); assert.equal(h.st().phase, 'blocked');
  h.c.start(); await h.tick();
  assert.equal(h.st().audio, 'failed'); assert.equal(h.st().step.lang, 'fa');
  await h.tick(silentDurationMs(INTRO_STEPS[0]) + DEFAULT_TIMINGS.fadeMs + 10); await h.tick();
  assert.equal(h.st().step.lang, 'ps'); assert.equal(h.st().phase, 'blocked');
  h.c.skip(); await h.tick(); assert.equal(h.ended, 'skipped');
});

test('missing/failed audio files: text-only fallback advances through all languages and completes', async () => {
  for (const mode of ['reject', 'error'] as const) {
    const h = harness(() => mode); h.c.start(); await h.tick();
    assert.equal(h.st().audio, 'failed'); assert.equal(h.st().step.lang, 'fa');
    await h.tick(silentDurationMs(INTRO_STEPS[0]) + DEFAULT_TIMINGS.fadeMs + 10); await h.tick();
    assert.equal(h.st().step.lang, 'ps');
    await h.tick(60000); await h.tick(60000);
    assert.equal(h.ended, 'completed', mode);
  }
});

test('audio that never loads/starts (network stall) is abandoned after the load timeout', async () => {
  const h = harness(() => 'hang');
  // 'hang' = play() resolves nothing special; emulate pending promise
  const orig = FakeAudio.prototype.play; FakeAudio.prototype.play = function () { return new Promise<void>(() => {}); };
  try {
    h.c.start(); await h.tick(); assert.equal(h.st().phase, 'loading');
    await h.tick(DEFAULT_TIMINGS.loadTimeoutMs + 5); await h.tick();
    assert.equal(h.st().audio, 'failed');
    await h.tick(200000); assert.equal(h.ended, 'completed');
  } finally { FakeAudio.prototype.play = orig; }
});

test('stalled playback (no ended event) is bounded by watchdog', async () => {
  const h = harness(); h.c.start(); await h.tick();
  await h.tick(DEFAULT_TIMINGS.maxStepMs + DEFAULT_TIMINGS.fadeMs + 10); await h.tick();
  assert.equal(h.st().step.lang, 'ps');
});

test('known audio duration tightens the watchdog', async () => {
  const h = harness(); h.c.start(); await h.tick();
  Object.defineProperty(h.last(), 'duration', { value: 5 }); h.last().emit('loadedmetadata');
  await h.tick(5000 + DEFAULT_TIMINGS.stallGraceMs + DEFAULT_TIMINGS.fadeMs + 10); await h.tick();
  assert.equal(h.st().step.lang, 'ps');
});

test('destroy (unmount) stops audio, removes listeners, cancels timers, emits nothing further', async () => {
  const h = harness(); h.c.start(); await h.tick(); const a = h.last();
  const n = h.states.length; h.c.destroy();
  assert.equal(FakeAudio.playing.size, 0); assert.equal(a.listeners('ended'), 0); assert.equal(h.timers.size, 0);
  a.emit('ended'); await h.tick(300000);
  assert.equal(h.states.length, n); assert.equal(h.ended, null);
});

test('createAudio throwing does not freeze the sequence', async () => {
  let now = 0; const timers: Array<[number, () => void]> = []; let ended: string | null = null;
  const c = new IntroController(INTRO_STEPS, {
    createAudio: () => { throw new Error('no Audio'); },
    setTimer: (fn, ms) => { timers.push([now + ms, fn]); return timers.length; },
    clearTimer: () => {},
  }, () => {}, (w) => { ended = w; });
  c.start();
  for (let i = 0; i < 20 && !ended; i++) { timers.sort((a, b) => a[0] - b[0]); const t = timers.shift(); if (!t) break; now = t[0]; t[1](); }
  assert.equal(ended, 'completed');
});

// ---- wiring / integrity (static) ----
const root = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test('WelcomeIntro: wired into the entry page, accessible controls, reduced-motion + WebGL fallback', () => {
  assert.match(read('components/HomeClient.tsx'), /import WelcomeIntro from '@\/components\/WelcomeIntro'/);
  assert.match(read('components/HomeClient.tsx'), /<WelcomeIntro\/>/);
  const c = read('components/WelcomeIntro.tsx');
  assert.match(c, /prefers-reduced-motion/); assert.match(c, /webglSupported/);
  assert.match(c, /aria-pressed/); assert.match(c, /شروع \/ Start/); assert.match(c, /Escape/); assert.match(c, /aria-live/);
  assert.match(c, /dir=\{st\.step\.dir\}/); assert.match(c, /lang=\{st\.step\.htmlLang\}/);
  assert.match(read('app/globals.css'), /prefers-reduced-motion:reduce\)\{\.wi,/);
  assert.match(read('app/globals.css'), /@media \(max-width:520px\)\{\.wiStatic/);
});

test('intro does not touch authentication, session, API or middleware', () => {
  for (const f of ['components/WelcomeIntro.tsx', 'lib/welcome-intro-core.ts', 'lib/welcome-flag-gl.ts']) {
    const s = read(f);
    assert.doesNotMatch(s, /lib\/(auth|login-flow|login-policy|guard|mfa|otp-login)|fetch\(|document\.cookie|\/api\//, f);
  }
  // runtime uses only local audio files, never an external TTS/API
  assert.doesNotMatch(read('lib/welcome-intro-core.ts'), /https?:\/\//);
  assert.match(read('lib/welcome-intro-core.ts'), /\/audio\/welcome-fa\.mp3/);
});

test('speechSynthesis (possibly female / platform voices) is never used as a substitute', () => {
  for (const f of ['components/WelcomeIntro.tsx', 'lib/welcome-intro-core.ts']) assert.doesNotMatch(read(f), /speechSynthesis|SpeechSynthesisUtterance/);
});

test('the three local audio files exist and are non-trivial MP3s', () => {
  for (const s of INTRO_STEPS) {
    const f = path.join(root, 'public', s.audio.replace(/^\//, ''));
    const b = fs.readFileSync(f);
    assert.ok(b.length > 20_000, s.audio);
    assert.ok(b.subarray(0, 3).toString('latin1') === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0), s.audio + ' is not MP3');
  }
});

test('audio manifest/README documents the exact scripts and current availability', () => {
  const r = read('public/audio/README.md');
  for (const s of INTRO_STEPS) { assert.ok(r.includes(s.heading), s.lang); assert.ok(r.includes(s.message), s.lang); }
  assert.match(r, /NOT VERIFIED/);
});

// ---- verse / bigger flag / tap-anywhere autoplay ----
import { WELCOME_VERSE } from '../lib/welcome-intro-core';

test('Quran verse (Al-Ma\u2019idah 5:2) is shown at the top with a translation for every language', () => {
  assert.ok(WELCOME_VERSE.ar.includes('وَتَعَاوَنُوا') && WELCOME_VERSE.ar.includes('الْبِرِّ'));
  for (const l of ['fa', 'ps', 'en'] as const) { assert.ok(WELCOME_VERSE.tr[l].length > 10, l); assert.ok(WELCOME_VERSE.ref[l].length > 3, l); }
  const c = read('components/WelcomeIntro.tsx');
  assert.match(c, /className="wiVerse"/); assert.match(c, /lang="ar" dir="rtl"/); assert.match(c, /WELCOME_VERSE\.tr\[st\.step\.lang\]/);
  // verse sits above the flag stage and the text in the DOM order
  assert.ok(c.indexOf('wiVerse') < c.indexOf('wiStage') && c.indexOf('wiStage') < c.indexOf('wiBody'));
});

test('flag: correct 2:1 cloth, fitted to the stage band, no stretching', () => {
  const g = read('lib/welcome-flag-gl.ts');
  assert.match(g, /W = 3\.0, H = 1\.5/); assert.match(g, /getBand/);
  assert.match(read('components/WelcomeIntro.tsx'), /getBand:/);
});

test('autoplay: tried immediately; when the browser blocks it, the first tap/click/key anywhere starts the voice', () => {
  const c = read('components/WelcomeIntro.tsx');
  assert.match(c, /st\.phase !== 'blocked'/); assert.match(c, /'pointerdown', 'touchend', 'keydown'/);
  assert.match(c, /ctrl\.current\?\.start\(\)/); assert.match(c, /Tap anywhere to start the voice/);
});
