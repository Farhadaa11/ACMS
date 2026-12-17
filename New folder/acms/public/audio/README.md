# Welcome-intro audio files

**Status: files PRESENT, language mapping NOT VERIFIED.**

The three files were supplied by the project owner (mono, 44.1 kHz, 128 kbps MP3, 9-10 s each).
They were mapped to languages by duration only, because no speech-recognition tool was available
when they were added. **A native speaker must confirm that `welcome-fa` is Dari, `welcome-ps` is Pashto,
`welcome-en` is English, that each reads the exact script below, and that the voice is male.**
If two are swapped, just rename the files; no code change is needed.

## Required files (exact names)

| File | Language | Voice |
|---|---|---|
| `welcome-fa.mp3` | Dari / Persian | mature, calm, professional **male** |
| `welcome-ps.mp3` | Pashto | mature, calm, professional **male** |
| `welcome-en.mp3` | English | mature, calm, professional **male** |

Replace the files in this folder (`public/audio/`) to change a voice. No code change is needed.
Verify with `npm run check:welcome-audio`.

## Exact scripts (must match the on-screen text; defined in `lib/welcome-intro-core.ts`)

### Dari (`welcome-fa.mp3`)

خوش آمدید به خدمات کنسولی آنلاین سفارت امارت اسلامی افغانستان.

لطفاً اطلاعات خود را با دقت و به‌صورت صحیح وارد نمایید.

### Pashto (`welcome-ps.mp3`)

د افغانستان اسلامي امارت سفارت د انلاین قونسلي خدمتونو ته ښه راغلاست.

مهرباني وکړئ خپل معلومات په دقت او سم ډول داخل کړئ.

### English (`welcome-en.mp3`)

Welcome to the Online Consular Services of the Embassy of the Islamic Emirate of Afghanistan.

Please enter your information carefully and accurately.

## Recommended encoding

```
ffmpeg -i source.wav -ac 1 -ar 24000 -c:a libmp3lame -b:a 64k welcome-fa.mp3
```

Mono, 24 kHz, 64 kbps keeps each file small (typically < 300 KB). Normalize loudness
similarly across the three files (about -16 LUFS). No leading silence is needed:
the sequence advances on the real `ended` event.

## Choosing a TTS engine / voice (to do offline, outside runtime)

Generate once during development, commit the files, play them locally. Before adopting an
engine check: (1) it has a **male** voice for each of Dari/Persian, Pashto and English;
(2) license permits embedding the output in a government application; (3) model size;
(4) a native-speaker review of pronunciation. Pashto male neural voices are scarce; if no
suitable engine exists, a studio recording by a native male speaker is the safe alternative.
