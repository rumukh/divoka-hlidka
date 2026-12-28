# Audio

All sound of *Divoká hlídka*: what there is, how the game should play it, how it was made and how to
make it again. Tools are in `tools/audio`, results in `public/audio`, the list of files with loop
points and levels in `src/audio/manifest.json`. Working files (lossless takes, voice takes, pictures,
listening demos) are in `.captures/audio` and are not part of the repository.

| Part | Files | Size | Made with |
| --- | --- | --- | --- |
| `music/` | 24 MP3, stereo, 99 to 164 kbit/s | 44.2 MB | ACE-Step 1.5 XL-SFT on the local GPU |
| `voice/` | 521 MP3, mono, 24 kHz, about 50 kbit/s | 15.3 MB | Azure Speech and own shaping |
| `sfx/` | 140 FLAC, mono, 44.1 kHz, 16 bit | 6.9 MB | `sfx.py`, synthesised from nothing |
| `loops/` | 18 MP3 and 1 WAV | 3.3 MB | `loops.py`, synthesised from nothing |

Effects are loaded at the start of the game, four at a time; those with `only` when somebody goes to that place. Music, voices and loops are loaded when
they are needed. Decoded sound is big (two minutes of music fill 50 MB), so `Sound` keeps only the last
200 MB of it; effects always stay.

## How to play it

- **`gain`** is the level in the game. Files are stored loud and equal (music -18 LUFS, voice
  -16 LUFS, effects with peaks at -3 dBFS); `gain` turns that into a mix. Voices have no `gain`: play
  them at 1. They are mono, and a mono file on two loudspeakers sounds 3 dB louder than its number.
- **The master bus has a limiter** (`DynamicsCompressorNode`), because music, voice and a big effect
  together can reach +1 dBFS. Browsers raise the output of this node by 0.6 of what a full signal
  loses, and so it clipped at first; a gain behind it takes that back. `node tools/listen.mjs` records
  what comes out while the bot plays and measures peaks and how far the voices stand out.
- **Turn the music down to about half under speech.** `scene.mp3` was mixed that way.
- **Versions**: `near_a`, `near_b` and `near_c` are the same sound three times. `Sound.play('near')`
  takes one of them, never the same twice in a row. Whatever ends in `_a` to `_e` works like this.
- **`vary`**: noises that come often (jets, breaking things, close passes, drops) play up to 4 to 10 %
  faster or slower, a little different every time. Sounds with a melody never do.
- **Names that do not exist are silent**, and a track that does not exist changes nothing.
- **Music** starts at 0 and jumps from `loopEnd` to `loopStart`. `loop = true` on an
  `AudioBufferSourceNode` is enough: the seam is built into the file. The 1.2 seconds behind `loopEnd`
  repeat the music from `loopStart`. `victory` has `loopEnd` 0: it ends.
- **Changing the music**: `Sound.playMusic(id, fade)` fades from one track to the other as soon as the
  new one is loaded. A track that comes back within five minutes goes on where it was, on the first beat
  of a bar (`bars` tells how long a bar is). `duel` and `chase` are `fresh`: they always start with their
  first note. `playMusic(null)` makes it quiet and forgets all places.
- **`bpm`** is the measured tempo, not the one that was ordered; beats fall on `loopStart` + 12 ms.
- **`loops`** never start with a seam either. MP3 loops have a quarter of a second of run-in before
  `loopStart`, so always use the loop points. `Sound.loop(id, gain, fade)` starts, changes and (with 0)
  ends one. `Sound.setLoopGain(id, value)` is for `wind_loop`, `flood_loop` and `avalanche_loop`, whose volume
  follows the flight: call it in every picture; at 0 the loop goes on silently.
- **Pitched effects** are in C major pentatonic. `dust` is a C6; climb the scale with `playbackRate`
  `2 ** (n / 12)` for n = 0, 2, 4, 7, 9, 12, 14, 16, ... The bell is an A with C and E in it.
- **`foe_charge`** fits the fight: the engine revs up for 0.85 s, and he passes the hero 0.85 s later.

## Music

| Track | Take | Tempo | Key | Loop | What it is |
| --- | --- | --- | --- | --- | --- |
| `title` | 2102 | 85 | C major | 40 bars, 113 s | Celesta and harp, strings, wordless choir from 0:45 |
| `cave` | 2201 | 122 | C major | 60 bars, 118 s | Mallets, glass bells, light percussion |
| `grove` | 3101 | 125 | F major | 80 bars, 115 s | Dreamy waltz: glass, celesta, pizzicato |
| `river` | 3212 | 140 | C major | 64 bars, 110 s | Racing strings and piano over toms, brass sings above |
| `mine` | 3301 | 112 | D major, D minor | 52 bars, 111 s | Low brass sneaks to the beat of hammers |
| `pond` | 2303 | 125 | G / C major | 56 bars, 107 s | Lightly swung; clarinet, accordion, bass; 21 s intro |
| `reeds` | 3411 | 100 | A minor | 48 bars, 115 s | A low reed creeps over a pattern of marimba |
| `mill` | 3521 | 119 | E minor | 56 bars, 113 s | A polka in the night with accordion; tuned down from F minor |
| `town` | 2402 | 134 | A minor | 64 bars, 115 s | Fiddle and cimbalom dance with orchestra |
| `market` | 3601 | 167 | G / C major | 72 bars, 103 s | Fast swing with fiddle, clarinet and guitars |
| `clock` | 3711 | 118 | A minor | 66 bars, 134 s | Harpsichord and bells run like clockwork, with two short breaths |
| `castle` | 3811 | 126 | C major | 50 bars, 95 s | Puffed-up brass parade; fanfare and 43 s until the loop begins |
| `isles` | 3911 | 104 | D major, B minor | 45 bars, 104 s | Flute high above strings; quiet and wide in turn |
| `thunder` | 4031 | 151 | A minor | 73 bars, 116 s | Violins race through the storm; 13 s intro |
| `boss` | 2502 | 142 | A minor, E major | 64 bars, 108 s | Harpsichord and organ; 17 s intro |
| `library` | 5103 | 116 | A minor | 48 bars, 99 s | Woodwinds tiptoe over plucked strings; 29 s until the loop begins |
| `ink` | 5202 | 108 | B minor, D major | 56 bars, 124 s | A dark, gliding night piece over marimba and bass |
| `paper` | 5304 | 134 | G / C major | 56 bars, 100 s | Light-footed, with ukulele, toy piano and small percussion |
| `den` | 5401 | 120 | A major | 64 bars, 128 s | A fat, waddling comedy march for Captain Kaňka's den |
| `duel` | 4101 | 138 | A major, A minor | 54 bars, 94 s | Comic march for trombones and trumpet; 36 s until the loop begins |
| `chase` | 4201 | 172 | D major, D minor | 84 bars, 117 s | Breathless gallop, always from the first note |
| `patrol` | 4301 | 122 | D minor | 56 bars, 110 s | Night jazz: walking bass, saxophone, vibraphone |
| `victory` | 2611, 2602 | 110 | C major | none, 24 s | Brass fanfare, lands on the warm ending of another take |
| `story` | 2702 | 70 | A minor | 20 bars, 69 s | Harp, cello and strings, quiet |

`tools/audio/music/tracks.json` holds captions, seeds, the chosen take and the rough loop places.

1. `generate.ps1` renders the takes (50 steps, instrumental) with the ACE-Step helper of the local
   skill. It uses the PyTorch planner, waits while others need the graphics card or the memory, and
   restarts the service when memory runs short. A take needs 5 to 15 minutes.
2. `analyse.py` measures level, dropouts, tempo, key, foreign notes and similar places, one picture per
   take. It proposes loops of whole phrases that begin on a "one".
3. `master.py` finds the exact loop points, builds the seam, sets the level and encodes. `tune` plays a
   take so many semitones higher or lower, like a tape. A take that never repeats itself can jump from
   one entrance to another (`entrances`).

Takes were chosen by measurement: no dropouts, steady tempo, right instruments and right style according
to an AudioSet classifier and a model that compares music with descriptions, no words, few notes that rub
against the pentatonic effects (C#, D#, G#), and good marks from a model that predicts how listeners rate
music (the tracks of the longer flights get 7.3 to 7.9 of 10 for enjoyment, the older ones 7.3 to 8.0, those of the
Night Library 7.6 to 7.7). Alternatives are
kept: to use another take, change `use` and `loop` and run `master.py`.

## Voices

| Character | Azure voice | Shaping |
| --- | --- | --- |
| Babička Echo | `cs-CZ-Harper:MAI-Voice-2.1`, style audiobook | a little lower and slower, warm, a touch of room |
| Jiskra | `en-US-Jelly:DragonHDOmniLatestNeural` | smaller mouth (+7 %), higher, 5 % faster, short pauses |
| Komárula | `en-US-Ava:DragonHDOmniLatestNeural` | wider melody, nasal resonance, wings hum along |
| Kapitáni | `en-US-Lewis:DragonHDOmniLatestNeural` | much smaller mouth (+20 %), higher, tin sound, wings |
| Kapitán Bodec | `cs-CZ-Grant:MAI-Voice-2.1`, style audiobook | bigger mouth, lower, gravel (every second swing of the vocal cords is weaker), heavy wings |
| Kapitán Šplouch | `en-US-Brian:DragonHDOmniLatestNeural` | round and lively, higher and 9 % faster, brass helmet, trembling voice with bubbles |
| Kapitán Kudla | `en-US-Andrew:DragonHDOmniV2Neural` | higher, wide melody, long pauses, nose and visor |
| Rezek | `en-US-Goldenspark:DragonHDOmniLatestNeural` | half a boy, half a teenager: lower, bigger mouth, wider melody, 10 % faster |
| Kapitán Kaňka | `en-US-Adam:DragonHDOmniLatestNeural` | a much bigger mouth (12 %), warm at the bottom and dull at the top, long pauses; the voice wobbles a little, like his belly |

`audition.py` finds voices: 39 of them read the same difficult Czech lines, and with `--part bodec` the
candidates for one character read lines of his own. The multilingual voices above speak Czech as
accurately as the native ones (pronunciation 98 to 99 of 100) and can act: every line has its own
directions in `directions.json`. Several readings compete for each line; the winner is the one that is
understood best and is lively enough.

### New lines

```
python tools\audio\voices.py              speaks everything that is new or changed, then writes the manifest
python tools\audio\voices.py --list       only shows what that would be
python tools\audio\voices.py --retry      also gives lines that were not understood more readings
python tools\audio\voices.py --force ID   another reading of a line that does not please
```

- Write the line into `content/voice-lines.json` or `content/voice-lines-<chapter>.json` and run the
  first command. That is all. `spoken.json` remembers which text every file says, so that finished lines
  are left alone, also on another machine. A changed text is spoken again; a line that disappears from
  the texts loses its file.
- **Directions** are optional. Without them the voice takes the styles of its character, or a guess from
  the words ("Uhni!" is urgent, "Pst" is secretive). For more, add a line to `directions.json`:
  `"mine.jump": {"styles": ["shocked", "surprised", "laughing"]}`. Any word for a feeling works as a
  style. `takes` asks for more readings, `say` gives the voice another spelling ("Já se vrátím!" for
  "Já se vrátííím!"). Echo and Bodec have voices that find the tone by themselves.
- At the end the tool lists what an unbiased recogniser heard differently. Cries such as "Au!" or
  "Blub!" do not count. `--retry` gives these lines six more readings.
- A new character needs an entry in `CAST` and, if he should not sound like his voice, in `character()`.
- Mathematical signs are spoken as words ("6 · 7 = 42" is "šest krát sedm rovná se čtyřicet dva").
- One second of speech takes about 6 kB, an average line 21 kB.
- Sign in with `az login`; the key is read into memory and never stored. A new reading is never
  exactly like the old one, so keep `.captures/audio/voice/takes` if you want to change the shaping
  (`--shape` works offline from there).

Every finished file was checked by a recogniser that did not know the text. Of the 330 lines that
came with the longer flights it understood 319 word for word (or the same sounds), of the 100 lines of the
Night Library 97; in the others a single word sounded a little different to it. Their pronunciation was rated
98.3 and 98.2 of 100. The choice
was made by these measurements, not by ear.

## Effects and loops

`sfx.py` and `loops.py` compute everything from noise, resonators, strings, FM and filters (`synth.py`).
There are no samples. The same script always gives the same files. The number in `@effect(...)` is
how loud an effect should feel in the game; change it there and run `manifest.py`. Ingredients that
several effects share are in `parts.py`; `sfx_air.py` holds the effects of the longer flights,
`sfx_duel.py` those of fights, races and rewards, `sfx_library.py` those of paper, ink and falling books.

Loops are computed on a circle, so there is nothing to hide at the seam.

| Name | What it is for |
| --- | --- |
| `near`, `pass`, `formation` | a close pass, cleanly through an opening, a whole swarm caught |
| `gold_start`, `gold_won`, `gold_lost` | the golden mosquito |
| `shot`, `parry`, `parry_back` | a drop is spat, knocked away, sent back |
| `shield_lost`, `shield_back`, `warn` | the shield took a blow, came back; something starts to move |
| `jet_geyser`, `_steam`, `_spores`, `_bubbles`, `_sparks`, `_smoke`, `_bolt`, `_gust`, `_ink`, `_wax` | jets, by their look |
| `smash_wood`, `_rock`, `_web`, `_glass`, `_paper` | things that break |
| `door_open`, `door_enter`, `door_leave` | secret passages |
| `moo` | the cow Stračena, who turns up in every flight of the storm |
| `foe_enter`, `_shoot`, `_charge`, `_parried`, `_hit`, `_down` | the big captains |
| `race_start`, `_won`, `_lost`; `chase_start`, `_caught`, `_escaped` | race and chase |
| `badge`, `feat`, `join`, `album`, `learn`, `resume`, `mode` | rewards and menus |
| `leaf`, `book_open` | a page of the Kniha nocí is turned; the book opens before a page is read |
| `topple`, `gush`, `tip_over`, `window_open`, `page_big`, `unfold`, `clasp`, `stars_on`, `hik`, `whale`, `letters_free` | moments of the Night Library: a bookcase falls, an inkwell pours out or tips over, a window flies open, a page as large as a house is turned, a pop-up picture snaps open, a clasp, painted stars light up, a hiccup far away, a letter as large as a whale, all letters fly free |
| `stamp`, `snip`, `piston`, `drawer` | things that strike in a rhythm (`BEATS` in `soundtrack.ts`): they are heard at the moment they strike |
| `drop_down`, `land_book`, `land_wax`, `land_point` | what falls, and how it lands (`LANDING` there) |
| `wind_loop`, `flood_loop`, `avalanche_loop` | wind, water and falling bookcases whose volume follows the flight |
| `amb_mine`, `amb_mill`, `amb_market`, `amb_clock`, `amb_library`, `amb_ink`, `amb_paper`, `amb_den` | places |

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
missing, clips, is not in the manifest, or when the size targets are exceeded. It remembers the
measurements of files that did not change.

## Rights

- **Music**: generated for this game with ACE-Step 1.5 (code and weights under the MIT licence). Its
  authors ask users to say that AI was involved.
- **Voices**: synthetic voices of Azure Speech, used under the terms of the Azure subscription. The
  voices of Babička Echo and Kapitán Bodec are preview voices. Microsoft's code of conduct for text to
  speech requires that listeners are told the voices are synthetic.
- **Effects and loops**: our own code, no third-party material.

A line for the credits that covers both: *Hudba a hlasy vznikly s pomocí umělé inteligence
(ACE-Step 1.5, Azure Speech).*
