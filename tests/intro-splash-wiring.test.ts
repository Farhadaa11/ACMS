import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test('intro assets exist with correct formats', () => {
  const png = fs.readFileSync(path.join(root, 'public/images/acms-homepage-hero.png'));
  assert.ok(png.length > 20_000);
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(png.readUInt32BE(16), 941);
  assert.equal(png.readUInt32BE(20), 1672);

  const mp3 = fs.readFileSync(path.join(root, 'public/audio/acms_intro.mp3'));
  assert.ok(mp3.length > 20_000);
  assert.ok(mp3.subarray(0, 3).toString('latin1') === 'ID3' || (mp3[0] === 0xff && (mp3[1] & 0xe0) === 0xe0), 'intro audio is not MP3');
});

test('WelcomeIntro uses only the single local intro audio, starts on Play, never traps the visitor', () => {
  const c = read('components/WelcomeIntro.tsx');
  assert.match(c, /\/audio\/acms_intro\.mp3/);
  assert.match(c, /new Audio\(INTRO_AUDIO_SRC\)/);
  assert.doesNotMatch(c, /cdn\.islamic\.network|https?:\/\//);
  assert.doesNotMatch(c, /speechSynthesis|SpeechSynthesisUtterance/);
  assert.doesNotMatch(c, /Tap anywhere|pointerdown|acms_welcome/);
  assert.match(c, /Escape/);
  assert.match(c, /ورود به وب‌سایت/);
  assert.match(c, /رد کردن معرفی/);
  assert.match(c, /acms_intro_done|INTRO_SESSION_KEY/);
  assert.match(c, /prefers-reduced-motion/);
});

test('homepage hero uses the supplied hero image with emblem fallback and badge', () => {
  const h = read('components/HomeClient.tsx');
  assert.match(h, /\/images\/acms-homepage-hero\.png/);
  assert.match(h, /HeroImage/);
  assert.doesNotMatch(h, /<WavingFlag/);
  assert.match(h, /heroEmblemBadge/);
  assert.match(h, /<WelcomeIntro\/>/);
  const css = read('app/globals.css');
  assert.match(css, /\.heroImgWrap/);
  assert.match(css, /\.wi2Shell/);
  assert.match(css, /\.wi2Play/);
});

test('intro control labels are translated for ps/en in the biometric dictionary', () => {
  const d = read('lib/i18n/dict-biometric.ts');
  for (const k of ['پخش معرفی', 'توقف پخش', 'ادامه پخش', 'ورود به وب‌سایت', 'رد کردن معرفی']) {
    assert.ok(d.includes(`'${k}':`), k);
  }
});
