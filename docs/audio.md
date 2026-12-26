# Audio

All sound of *Divoká hlídka*: what there is, how the game should play it, how it was made and how to
make it again. Tools are in `tools/audio`, results in `public/audio`, the list of files with loop
points and levels in `src/audio/manifest.json`. Working files (lossless takes, voice takes, pictures,
listening demos) are in `.captures/audio` and are not part of the repository.

| Part | Files | Size | Made with |
| --- | --- | --- | --- |
| `music/` | 7 MP3, stereo, 139 to 164 kbit/s | 13.9 MB | ACE-Step 1.5 XL-SFT on the local GPU |
| `voice/` | 91 MP3, mono, 24 kHz, about 50 kbit/s | 2.5 MB | Azure Speech and own shaping |
| `sfx/` | 62 WAV, mono, 44.1 kHz, 16 bit | 5.2 MB | `sfx.py`, synthesised from nothing |
| `loops/` | 7 MP3, 1 WAV | 1.3 MB | `loops.py`, synthesised from nothing |

## How to play it

- **`gain`** is the level in the game. Files are stored loud and equal (music -18 LUFS, voice
  -16 LUFS, effects with peaks at -3 dBFS); `gain` turns that into a mix. Voices have no `gain`: play
  them at 1. They are mono, and a mono file on two loudspeakers sounds 3 dB louder than its number.
- **The master bus has a limiter** (`DynamicsCompressorNode`), because music, voice and a big effect
  together can reach +1 dBFS. Browsers raise the output of this node by 0.6 of what a full signal
  loses, and so it clipped at first; a gain behind it takes that back. `node tools/listen.mjs` records
  what comes out while the bot plays and measures peaks and how far the voices stand out.
- **Turn the music down to about half under speech.** `scene.mp3` was mixed that way.
- **Music** starts at 0 and jumps from `loopEnd` to `loopStart`. `loop = true` on an
  `AudioBufferSourceNode` is enough: the seam is built into the file. For a crossfade use a
  **linear** one of at most one second. The 1.2 seconds behind `loopEnd` repeat the music from
  `loopStart`, so an equal-power fade would swell. `victory` has `loopEnd` 0: it ends.
- **`bpm`** is the measured tempo, not the one that was ordered; beats fall on `loopStart` + 12 ms.
- **`loops`** never start with a seam either. MP3 loops have a quarter of a second of run-in before
  `loopStart`, so always use the loop points. `turbo_loop` is in this group, not in `sfx`.
- **Pitched effects** are in C major pentatonic. `dust` is a C6; climb the scale with `playbackRate`
  `2 ** (n / 12)` for n = 0, 2, 4, 7, 9, 12, 14, 16, ... The bell is an A with C and E in it.

## Music

| Track | Take | Tempo | Key | Loop | What it is |
| --- | --- | --- | --- | --- | --- |
| `title` | 2102 | 84.6 | C major | 40 bars, 113 s | Celesta and harp, strings, wordless choir from 0:45 |
| `cave` | 2201 | 122 | C major | 60 bars, 118 s | Mallets, glass bells, light percussion |
| `pond` | 2303 | 125.5 | G / C major | 56 bars, 107 s | Lightly swung; clarinet, accordion, bass; 21 s intro |
| `town` | 2402 | 134 | A minor | 64 bars, 115 s | Fiddle and cimbalom dance with orchestra |
| `boss` | 2502 | 142 | A minor, E major | 64 bars, 108 s | Harpsichord and organ; 17 s intro |
| `victory` | 2611, 2602 | 110 | C major | none, 24 s | Brass fanfare, lands on the warm ending of another take |
| `story` | 2702 | 70 | A minor | 20 bars, 69 s | Harp, cello and strings, quiet |

`tools/audio/music/tracks.json` holds captions, seeds, the chosen take and the rough loop places.

1. `generate.ps1` renders the takes (50 steps, instrumental) with the ACE-Step helper of the local
   skill. It uses the PyTorch planner and restarts the service when it gets too big, because the
   service otherwise eats all video memory and up to 90 GB of RAM. A take needs 4 to 10 minutes.
2. `analyse.py` measures level, dropouts, tempo, key and similar places, one picture per take.
3. `master.py` finds the exact loop points, builds the seam, sets the level and encodes.

Takes were chosen by measurement: no dropouts, steady tempo, right instruments according to an
AudioSet classifier, no words (checked with a speech detector and Whisper), few notes outside C major.
Alternatives are kept: to use another take, change `use` and `loop` and run `master.py`. The first
candidate is `boss` 2503. It stays in A minor, so effects fit better, but it has hardly any harpsichord
and sounds more electronic.

## Voices

| Character | Azure voice | Shaping |
| --- | --- | --- |
| Babička Echo | `cs-CZ-Harper:MAI-Voice-2.1`, style audiobook | a little lower and slower, warm, a touch of room |
| Jiskra | `en-US-Jelly:DragonHDOmniLatestNeural` | smaller mouth (+7 %), higher, 5 % faster, short pauses |
| Komárula | `en-US-Ava:DragonHDOmniLatestNeural` | wider melody, nasal resonance, wings hum along |
| Kapitáni | `en-US-Lewis:DragonHDOmniLatestNeural` | much smaller mouth (+20 %), higher, tin sound, wings |

39 voices read the same difficult Czech lines (`audition.py`). The multilingual voices above speak
Czech as accurately as the native ones (pronunciation 98 to 99 of 100) and can act: every line has its
own directions in `voices.py` (`DIRECTIONS`). Several readings compete for each line; the winner is the
one that is understood best and is lively enough.

```
python tools\audio\voices.py              new and changed lines
python tools\audio\voices.py --force ID   another reading of a line
```

- Texts come from `content/voice-lines.json` and, when it exists, `content/lesson-lines.json` (same
  structure). Lines that disappear from the texts lose their file. Run `manifest.py` afterwards.
- Mathematical signs are spoken as words ("6 · 7 = 42" is "šest krát sedm rovná se čtyřicet dva").
- One second of speech takes about 6 kB. A hundred lesson lines add roughly 4 MB, which breaks the
  9 MB target for everything but music. Load lesson voices only when they are needed.
- Sign in with `az login`; the key is read into memory and never stored. A new reading is never
  exactly like the old one, so keep `.captures/audio/voice/takes` if you want to change the shaping
  (`--shape` works offline from there).

Every finished file was checked by two recognisers. Azure understood 84 of 91 lines (the same words or
the same sounds), Whisper large-v3 85. No line was misheard by both. The choice was made by these
measurements, not by ear.

## Effects and loops

`sfx.py` and `loops.py` compute everything from noise, resonators, strings, FM and filters (`synth.py`).
There are no samples. The same script always gives the same files. The number in `@effect(...)` is
how loud an effect should feel in the game; change it there and run `manifest.py`.

Loops are computed on a circle, so there is nothing to hide at the seam.

## Building it again

```
python -m venv .captures\audio\venv
.captures\audio\venv\Scripts\python -m pip install -r tools\audio\requirements.txt

pwsh tools\audio\music\generate.ps1       only for new takes; needs the GPU
python tools\audio\music\master.py
python tools\audio\voices.py
python tools\audio\sfx.py
python tools\audio\loops.py
python tools\audio\manifest.py            measures all files, writes the manifest, reports problems
python tools\audio\demo.py                listening demos with cue lists in .captures\audio
```

`python` is the one in the venv; `ffmpeg` has to be on the PATH. `manifest.py` fails when a file is
missing, clips, is not in the manifest, or when the size targets are exceeded.

## Rights

- **Music**: generated for this game with ACE-Step 1.5 (code and weights under the MIT licence). Its
  authors ask users to say that AI was involved.
- **Voices**: synthetic voices of Azure Speech, used under the terms of the Azure subscription. The
  voice of Babička Echo is a preview voice. Microsoft's code of conduct for text to speech requires
  that listeners are told the voices are synthetic.
- **Effects and loops**: our own code, no third-party material.

A line for the credits that covers both: *Hudba a hlasy vznikly s pomocí umělé inteligence
(ACE-Step 1.5, Azure Speech).*
