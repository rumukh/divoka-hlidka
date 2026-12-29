# Audio

All sound of *Divoká hlídka*: what there is, how the game should play it, how it was made and how to
make it again. Tools are in `tools/audio`, results in `public/audio`, the list of files with loop
points and levels in `src/audio/manifest.json`. Working files (lossless takes, voice takes, pictures,
listening demos) are in `.captures/audio` and are not part of the repository.

| Part | Files | Size | Made with |
| --- | --- | --- | --- |
| `music/` | 42 MP3, stereo, 99 to 164 kbit/s (18 for World 2) | 74.8 MB | ACE-Step 1.5 XL-SFT on the local GPU |
| `voice/` | 1188 MP3 (667 for World 2), mono, 24 kHz, about 55 kbit/s | 38.7 MB | Azure Speech and own shaping |
| `sfx/` | 339 FLAC, mono, 44.1 kHz, 16 bit (199 of them for World 2) | 15.5 MB | `sfx.py`, synthesised from nothing |
| `loops/` | 43 MP3 and 1 WAV (25 for World 2) | 6.9 MB | `loops.py`, synthesised from nothing |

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
  repeat the music from `loopStart`. `victory` and `post_victory` have `loopEnd` 0: they end.
- **Changing the music**: `Sound.playMusic(id, fade)` fades from one track to the other as soon as the
  new one is loaded. A track that comes back within five minutes goes on where it was, on the first beat
  of a bar (`bars` tells how long a bar is). `duel`, `chase`, `post_chase` and `post_race` are `fresh`: they
  always start with their first note. `playMusic(null)` makes it quiet and forgets all places.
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

### The music of World 2

| Track | Take | Tempo | Key | Loop | What it is |
| --- | --- | --- | --- | --- | --- |
| `post_title` | 6121 | 97 | C major | 48 bars, 119 s | Home in the old oak: the horn calls alone, then bells, woodwinds and a strolling bass |
| `oak` | 6211 | 123 | G major | 56 bars, 109 s | Fiddle and woodwinds run through the forest |
| `brook` | 6312 | 118 | C major | 52 bars, 106 s | Marimba ripples like water, a flute skips over it |
| `crowns` | 6416 | 128 | A minor, A major | 56 bars, 105 s | Fiddles and flute race over drums; the boldest of the forest |
| `square` | 6511 | 120 | G / C major | 56 bars, 112 s | Village band with accordion and brass, never out of breath |
| `roofs` | 6621 | 137 | G major | 64 bars, 112 s | Swing for a small band; twice it stops, and a muted trumpet calls; moved down from A major |
| `station` | 6713 | 133 | E minor | 64 bars, 115 s | Harmonica over the rhythm of wheels |
| `snow` | 6821 | 126 | C major | 56 bars, 107 s | Sleigh bells and strings; moved down from D major |
| `cable` | 6911 | 117 | C major | 48 bars, 98 s | An alphorn calls, then horns and strings stride up the mountain |
| `aurora` | 7012 | 96 | C major | 40 bars, 100 s | Harp and celesta, strings in slow waves; the loop begins after a breath |
| `camp` | 7112 | 107 | D major, D minor | 48 bars, 108 s | Low reeds and brass on tiptoe over pizzicato |
| `lodge` | 7214 | 113 | C major | 64 bars, 102 s | Comic waltz: harpsichord, clarinet and horns |
| `eve` | 7311 | 112 | C major | 48 bars, 103 s | Festive orchestra with flute and bells; the tempo breathes a little |
| `post_chase` | 7413 | 162 | A minor, A major | 64 bars, 95 s | Breathless gallop of fiddle and accordion, always from the first note |
| `post_race` | 7514 | 160 | G major | 80 bars, 120 s | A fiddle races, always from the first note; one stop, which the horn fills |
| `daily` | 7611 | 118 | G / C major | 56 bars, 114 s | Ukulele, flute and fiddle, easy-going |
| `post_story` | 7715 | 73 | C major | 34 bars, 112 s | Clarinet, harp and strings, quiet, in free tempo |
| `post_victory` | 7814 | 110 | C major | none, 20 s | Fanfare with bells, lands on a long chord |

The theme of World 2 is the call of a post horn: root, fifth, octave (C G C). It comes back in every track in other clothes: post horn,
alphorn, French horns, muted trumpet, harmonica, celesta. The model that makes the music does not keep to notes that are ordered in
words, so the call is written into the finished takes, where the harmony holds still and the melody rests.

1. `compose.py take` renders takes without the service of ACE-Step. Models and settings are the same, but the planner writes up to six
   scores at once and then leaves the graphics card. A take needs one to two minutes. All takes of World 2 were made this way, except the
   one of `post_title` (`generate.ps1`). The same seed gives other music in the two.
2. `posthorn.py` turns a take into the one that is used, for example 6201 into 6211. `calls` in `tracks.json` says in which bars, on which
   instruments and how loud the horn sounds. A small additive horn plays it, in tune with the take, and then the diffusion model plays the
   mixture once more with little freedom, so that it becomes one recording. On the way it can move a take to another key at the same speed
   (`shift`: `roofs` and `snow` came closer to the scale of the effects that way) and turn over a channel that is upside down (`flip`).
3. `analyse.py` and `master.py` as above. `bars` is for takes whose beat runs like a clock: the end of the loop follows from the tempo.

Some takes have one channel upside down. On headphones they only sound very wide, but on a single loudspeaker, as in some tablets, the two
sides cancel each other and much of the music is gone. `analyse.py` finds such takes now, and `flip` repairs them, also in `master.py`.

The marks for enjoyment are 7.5 to 8.3 of 10. In all tracks the calls stand out from the music around them, all seams keep the beat, and
two detectors found no voices. The choice was made by these measurements, not by ear.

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

### The cast of World 2

Thirty characters, and no two of them share a voice. Only four voices of Azure grew up with Czech, and two of those play in World 1, so these
come from all over the world. In the short names, `Omni` is `DragonHDOmniLatestNeural`, `Omni2` is `DragonHDOmniV2Neural`, `MAI` is `MAI-Voice-2.1`.

| Character | Azure voice | What makes the voice |
| --- | --- | --- |
| Poštmistr Razítko (`razitko`) | `ur-PK-Ghalib:DragonLatestNeural` | sounds like 58; dry, a pinch of gravel, a small wooden room, no hurry |
| Křikla (`krikla`) | `en-US-Phoebe:Omni` | small beak (+9 %), 318 Hz, 14 % faster, hardly any pauses |
| Zrzka (`zrzka`) | `zh-HK-HiuMaan:Omni2` | self-assured girl, a little husky, fast |
| Lovec Nimrod (`nimrod`) | `de-DE-Klaus:MAI` | big chest, wide melody, a hall as if he stood on a stage |
| Pytlík (`pytlik`) | `es-MX-Alejo:MAI` | light, shy, trembles a little |
| the marten (`kuna`) | `en-AU-Cyanspark:Omni` | velvet with a share of whisper, very near |
| Vločka (`vlocka`), her grandmother (`babicka`) | `ro-RO-Elena:MAI`, `en-US-Iris:MAI` | small and high; sounds like 65, in a room with a stove |
| hedgehog (`jezek`) | `hu-HU-Levente:MAI` | a small man with much gravel |
| snail (`snek`) | `pt-BR-Rafael:MAI` | a third slower than the voice was, long proud pauses |
| three mice (`mysky`) | `en-US-Jelly:Omni` | three throats that are never quite together, and a giggle at the end |
| woodpecker (`strakapoud`) | `zh-CN-Yunqi:Omni` | brisk, no pauses; when he says "ťuk", his beak knocks |
| owl (`vyr`) | `en-GB-Harry:MAI` | old, deep, a hollow tree; his "hú" takes longer than others' |
| beaver (`bobr`) | `ja-JP-Masaru:DragonHDLatestNeural` | much bigger mouth (13 %), 92 Hz, some gravel |
| tree frog (`rosnicka`) | `en-US-Serena:Omni2` | the weather forecast on a small radio; "kvá" is a real croak |
| otter (`vydra`) | `es-MX-Valeria:MAI` | young, sporty, 6 % faster |
| baker (`pekarka`) | `ru-RU-Masha:MAI` | big mouth (10 %), louder than her bakery |
| florist (`kvetinarka`) | `en-US-Dana:Omni` | airy and slow |
| bandmaster (`kapelnik`) | `it-IT-Luca:MAI` | the widest melody of all |
| stork (`cap`) | `en-US-Sage:MAI` | bone dry, through a long bill, which clatters in every pause |
| chimney sweep (`kominice`) | `en-US-Blushzephyr:Omni` | a laugh in the voice, soot in the throat |
| astronomer (`hvezdar`) | `en-US-Davis:Omni` | an old, excited whisper under a dome |
| station master (`vypravci`) | `zh-CN-YunxiaoMultilingualNeural` | comes out of the loudspeakers, here and at the other end of the platform |
| mountain hare (`zajic`) | `en-US-Andrew:Omni` | gasps for air before the first word and in every pause |
| gamekeeper (`hajny`) | `en-US-Grant:MAI` | a calm bass, 98 Hz, no hurry (his first voice could not say "srnky") |
| chamois (`kamzik`) | `tr-TR-Aydin:MAI` | flat and terse; the mountain opposite answers |
| marmot (`svist`) | `pt-PT-Rui:MAI` | dull and slow, half asleep |
| St Bernard (`bernardyn`) | `es-MX-JorgeMultilingualNeural` | 72 Hz, the biggest mouth of all (22 %) |
| lynx (`rys`) | `fr-FR-Marc:MAI` | soft and polite; he purrs while he talks |
| the cow Stračena (`stracena`) | `es-ES-ArabellaMultilingualNeural` | broad and slow; her "bú" is the `moo` of World 1's storm |

Babička Echo and Kapitán Kaňka keep their voices, Buřt only barks.

- **Files**: `cast_post.py` holds the cast, the equaliser, gravel, breath and room of everyone (`TIMBRE`), and what single characters do
  besides talking (`HABITS`: croak, knock, clatter, gasp, moo ...). The tools for that are in `voice_tools.py`.
- **Casting**: `audition_post.py` has the candidates and their lines (`audition.py --part nimrod`). First, 231 voices read two difficult lines.
  The good ones went on and read lines written for the characters, with acting styles, about 1000 readings in all. What decided: the
  recogniser, the pronunciation score, the age, sex and feeling that a model heard in them, and how different the voices are from
  each other and from those of World 1 (speaker similarity). In the end every character spoke test lines through the whole chain and was understood.
- **Shaping must not cost clarity**: `reshape()` changes the mouth, the melody and the pace, and the listeners hear the finished file again. Where
  it has become less clear than the reading was, up to 20 other readings are finished too, and the clearest file stays (`compete()`).
- **Words that a voice gets wrong**: none of these voices is at home in Czech, and each has words that it mispronounces again and again. `RESPELL` in
  `cast_post.py` has the spelling that helps ("Nymrod" for the jay, "Ateď" for the postmaster); for single lines there is `say` in `directions.json`.
- **Acting**: a voice of the `MAI` family has styles with names of its own (`acts` in the cast). Its directions have to use them: happy, joyful,
  excited, determined, hopeful, embarrassed, regretful, confused, surprised, relieved, fearful, angry, sad, disgusted, softvoice, whispering,
  shouting for most of them; Masha and Aydin know encouraging, friendlycheerful, serious, curious, reflective instead, Harry and Sage narrator and
  educational. Voices without styles find the tone by themselves.

### New lines

```
python tools\audio\voices.py              speaks everything that is new or changed, then writes the manifest
python tools\audio\voices.py --list       only shows what that would be
python tools\audio\voices.py oak.* mysky  only these lines: ids, all lines of a round, all lines of a character
python tools\audio\voices.py --read ...   only collects the readings; they are finished later
python tools\audio\voices.py --retry ...  also gives lines that a listener had doubts about more readings
python tools\audio\voices.py --force ID   another reading of a line that does not please
python tools\audio\voices.py --shape ...  the same reading, processed again (offline)
python tools\audio\voices.py --check ...  only listens to the finished files again
```

- Write the line into `content/voice-lines.json` or `content/voice-lines-<chapter>.json` and run the
  first command. That is all. `spoken.json` remembers for every file who says it, the text, and how it was made (a hash of voice,
  directions and spelling), so that finished lines are left alone, also on another machine: a second run costs nothing. When one of
  these changes, the line is spoken again; a line that disappears from the texts loses its file.
- **Directions** are optional. Without them the voice takes the styles of its character, or a guess from
  the words ("Uhni!" is urgent, "Pst" is secretive). For more, add a line to `directions.json`:
  `"mine.jump": {"styles": ["shocked", "surprised", "laughing"]}`. Any word for a feeling works as a
  style for the `Omni` voices. `takes` asks for more readings, `say` gives the voice another spelling ("Já se vrátím!" for
  "Já se vrátííím!"). Echo and Bodec have voices that find the tone by themselves.
- Somebody may change his mind in the middle of a line. `play` gives every part a style of its own, and may offer several ways:
  `"play": [[["angry", "Dopis? Pro mě? To bude omyl."], ["sad", "Mně nikdo nepíše. Ani o Vánocích."]], ...]`.
  Hushed lines have a low `drama`, so that a lively melody does not win. A single line can also have a `gap`, `pitch`, `speed` or `timbre` of its own.
- `say` and `play` repeat the words of a line. `text` beside them is the text they were made for: when an author has changed it since, they are
  left out, and the tool says so.
- **Two listeners** check every reading and every finished file. The recogniser of Azure knows Czech so well that it guesses: it writes "hoď" when the voice
  said "hod". Therefore a second one listens (`listen.py`: a wav2vec2 model for Czech that knows no words and writes down the letters it
  hears; it needs a Python with PyTorch, `HLIDKA_LISTENER`). `czech.py` lays its letters beside the text and counts the wrong sounds of every word; names
  count twice. A line that is not understood in every sound is read again, up to 24 times. Cries such as "Au!" or "Blub!" do not count.
- At the end the tool lists the lines that are still doubtful, with what was heard. `--retry` gives them six more readings.
- A new character needs an entry in `CAST` and, if he should not sound like his voice, in `character()`; in World 2 in `CAST_POST` and `TIMBRE`.
- Mathematical signs are spoken as words ("6 · 7 = 42" is "šest krát sedm rovná se čtyřicet dva").
- One second of speech takes about 7 kB, an average line 30 kB in World 1 and 35 kB in World 2. All voices together may have 40 MB (`VOICE_LIMIT` in `manifest.py`).
- Sign in with `az login`; the key is read into memory and never stored. A new reading is never
  exactly like the old one, so keep `.captures/audio/voice/takes` if you want to change the shaping
  (`--shape` works offline from there).

The 667 lines of World 2 (53 minutes, 30 speakers) were chosen from about 10 000 readings. The recogniser, which did not know the texts, understood
602 of the finished files word for word or to the same sounds, and 665 were right in every sound for at least one of the two listeners; the strict one
counts 0.24 wrong sounds in 100. Their pronunciation was rated 98.6 of 100 and they are as loud as those of World 1 (-16 LUFS). One word in 90
is stressed on a later syllable than the first, as with the native voice of Echo. The acting was checked against the directions with a model
that hears how excited a voice is, and lines that were too calm for a chase got another reading.

Every finished file of World 1 was checked by a recogniser that did not know the text. Of the 330 lines that
came with the longer flights it understood 319 word for word (or the same sounds), of the 100 lines of the
Night Library 97; in the others a single word sounded a little different to it. Their pronunciation was rated
98.3 and 98.2 of 100. The choice
was made by these measurements, not by ear.

## Effects and loops

`sfx.py` and `loops.py` compute everything from noise, resonators, strings, FM and filters (`synth.py`).
There are no samples. The same script always gives the same files. The number in `@effect(...)` is
how loud an effect should feel in the game; change it there and run `manifest.py`. Ingredients that
several effects share are in `parts.py`; `sfx_air.py` holds the effects of the longer flights,
`sfx_duel.py` those of fights, races and rewards, `sfx_library.py` those of paper, ink and falling books. World 2 has four modules:
`sfx_post.py` (the postwoman, her stops, the post office), `sfx_post_folk.py` (hunters and animals), `sfx_post_places.py` (things of
single rounds) and `sfx_post_scenes.py` (great moments that a scene calls by name).

Loops are computed on a circle, so there is nothing to hide at the seam. `circle.py` holds the register and the tools for that,
`loops.py` the loops of World 1, `loops_post.py` those of World 2.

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

### World 2: Letecká pošta

All effects have `only: "post"`: call `sound.preload('post')` when World 2 opens. Nobody says a word in them. The hunters talk through a
bassoon and a trombone, the animals have throats of their own, and every signal of the post is the call on which the music of World 2 is
built: root, fifth, octave, fifth, octave.

| Name | What it is for |
| --- | --- |
| `jump`, `jump_high`, `land_soft`, `land_hard` | a breath and the flick of her coat; paws, leaves, and "uff" from high up |
| `step_ground`, `_wood`, `_snow`, `_stone`, `_metal` | two paws at once: one sound for every leap, up to 7.7 a second |
| `glide_open`, `glide_close`, `bounce` | her skin snaps open and is folded; mushrooms, boughs, anything that throws her up |
| `splash`, `splash_small`, `waterfall_hit`, `fall_deep` | into the water (bubbles until she is back after a second), a small one, water on her head, over the edge |
| `hide_in`, `hide_out`, `hollow_in`, `hollow_out` | into and out of leaves; into and out of a secret hollow |
| `express`, `express_end`; `race_win`, `race_lose` | the horn calls and off she goes; the race with Zrzka (it starts with `race_start` of World 1) |
| `carry`, `jay_a` to `_e`, `jay_warn` | Křikla carries her; chatters; warns the whole wood |
| `nut` | C6 on a hazelnut: climb the scale with the rate, like `dust` |
| `letter_get`, `stamp_get`, `cone_take` | taken on the way |
| `cone_throw`, `cone_hit`, `cone_miss` | cones: thrown, on a hat, into the leaves |
| `net_throw`, `net_catch`, `wriggle`, `net_free` | the net flies for 0.5 s and lies on the ground; caught; a press of the key; free |
| `hunter_huh`, `hunter_hey`, `hunter_dizzy`, `hunter_step` | he has heard something; he has seen her; the hat is over his eyes; boots |
| `trap_creak`, `trap_snap` | a trap under tension; it closes |
| `dog_sniff`, `dog_bark`, `dog_happy`, `dog_howl` | Buřt. He barks every 0.34 s, as in the pictures |
| `marten_hiss`, `marten_run` | the marten. `marten_run` is a circle of 1.2 s: use it with `Sound.loop` |
| `owl_hoot`, `owl_wings`, `owl_swoop` | both fill the two seconds of her shadow; then she comes down |
| `letterbox`, `letterbox_flag`, `letter_back` | right: the letter falls, the flap shuts, the box hops (at 0.56 and 0.92 s); play the flag 0.24 s later. Wrong: spat out at 0.42 s, stamped at 0.76 s |
| `door_wood`, `door_wrong`; `log_echo`, `log_wrong`; `parcel`, `parcel_wrong`; `airmail`, `airmail_wrong` | gates, tunnel, chain and hunt, right and wrong |
| `scales`, `scales_wrong`; `safe_open`, `safe_wrong`; `bell_house`, `bell_wrong` | the three locks. The door of the safe moves from 0.6 s on |
| `horn_call`, `stamp_postmark`, `map_paper`, `nuts_pay`, `coins`, `sew` | in the post office; putting something on is `sew` or World 1's `equip` |
| `post_envelope`, `post_paper`, `post_stick`, `post_new`, `post_door` | results, album, a new stamp, a new colleague, from one world into the other |
| `freed`, `shake_bells` | a cage opens; something with tins and bells is touched |
| `awning_boing`, `drum_boing`, `tent_bounce`, `bough_boing`, `bed_boing` | what throws her up: canvas, drums, tents, boughs that have lost their snow, feather beds and pillows; everything else is `bounce` |
| `crate_break`, `branch_crack`, `board_crack`, `tile_crack`, `flap_clack` | what gives way below her: crates, branches, boards, tiles, flaps |
| `shutter`, `washing_line`, `awning` | what bangs and hums in the streets |
| `chestnut_roll`, `log_roll`, `cheese_roll` | something heavy rolls by, 2 s |
| `chestnut_drop`, `snow_drop` | from the moment it lets go; it lands after 0.7 s (11 units; for other heights use the rate `sqrt(11 / drop)`) |
| `ice_break`, `snow_thud`, `icicle_break`, `luggage` | the moment something lands |
| `hammer_fall`, `stamper`, `cymbals`, `snow_blow`, `steam_puff`, `peck` | dangers with a beat, at the moment they strike; `peck` is the beak of a woodpecker |
| `pot_drop` | a flower pot, from the moment it lets go; it lands after 0.67 s (10 units) |
| `weathercock`, `signal`, `turntable`, `searchlight`, `lift_motor`, `camera_click`, `clock_strike`, `gramophone_crackle`, `armour_clank`, `goulash_cannon` | things of the rounds |
| `train_horn`, `train_pass`, `cabin_bell`, `sledge_start`, `wind_gust`, `avalanche_far` | station and mountains |
| `ice_note_a` to `_e`, `ice_note` | ice that sings: C5 D5 E5 G5 A5; `ice_note` is a G5 for tunes that are played with the rate |
| `moon_out` | the end of the round in the crowns: the clouds let go of the moon |
| `ice_crack`, `ice_wake`, `home_letter` | the glacier: a crack that runs away, light in the ice, the letter from Siberia |
| `dam_creak`, `dam_crack`, `dam_break`; `snowball_crash`; `cheese_rock`, `_thump`, `_crash`, `_feathers`, `_home`; `pigeons` | great moments of the ravine, the snow and the market |
| `siren`, `splat`, `cannon`, `stampede`, `gate_crash` | the camp: the searchlight has found her, a dumpling hits her, she flies out of the goulash cannon, all cages open at once, Stračena does not stop for gates |
| `piano_key` | the lodge: a C4 on the piano; the scene plays its song with the rate |
| `avalanche`, `bell_small`, `bell_big` | the cable car: the slope lets go behind her, she pulls the cord, the chapel rings |
| `sleigh_bells`, `church_bells`, `firework` | Christmas Eve |

| Loop | What it is for |
| --- | --- |
| `amb_woods`, `amb_brook`, `amb_crowns` | the wood in autumn, the ravine, the tops of the trees at sunset |
| `amb_square`, `amb_roofs`, `amb_station` | market day, the blue hour above the town, a platform in the rain |
| `amb_snow`, `amb_peaks`, `amb_aurora` | snow and two tits, wind and the rope of the cable car, the glacier at night |
| `amb_camp`, `amb_lodge`, `amb_eve` | two fires and a hunter who snores, three clocks that do not agree, all bells of the valley |
| `amb_hollow` | the post office in the old oak (`amb_den` is the den of Kapitán Kaňka) |
| `glide_loop`, `climb_loop`, `wind_high` | the air under her skin (louder with the speed), claws on bark, the wind of the peaks |
| `chase_post` | something as large as a house rolls behind her: cheese, snowball. The water in the ravine is `flood_loop` of World 1 |
| `sledge_loop`, `train_loop`, `cow_loop`, `dog_loop` | what she rides on: sledge, mail train, Stračena, Buřt. Their legs keep the beat of the pictures |
| `engine_loop` | the engine house of the cable car: a big cog wheel (two seconds for a turn), the slapping belt, puffs of steam |
| `hunter_loop` | Nimrod runs behind her in his socks |
| `rain_loop`, `campfire_loop` | rain; one fire near by |

The numbers in the throats, bells, fires and drops (where a dog has its formants, how often a pigeon purrs) were not guessed. A search
changed them until an AudioSet classifier and a model that compares sounds with descriptions heard what was meant: bark 0.4 to 0.7, howl 0.9,
owl 0.9, sleigh bells 0.9, tick-tock 0.8, rain 0.8, pigeon 0.7, church bell 0.4 to 0.6, siren and piano 0.2 to 0.3 of 1. Every effect was then compared with those of World 1 in
level, colour and sharpness.

## Building it again

```
python -m venv .captures\audio\venv
.captures\audio\venv\Scripts\python -m pip install -r tools\audio\requirements.txt

pwsh tools\audio\music\generate.ps1       only for new takes; needs the GPU (World 2: compose.py take, with the Python of ACE-Step)
python tools\audio\music\posthorn.py      only for new takes of World 2: puts the horn in; needs the GPU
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
  voices of Babička Echo, Kapitán Bodec and, in World 2, all of the families `MAI`, `Omni2` and `DragonLatest` are preview voices. Microsoft's code of
  conduct for text to speech requires that listeners are told the voices are synthetic.
- **Effects and loops**: our own code, no third-party material.

A line for the credits that covers both: *Hudba a hlasy vznikly s pomocí umělé inteligence
(ACE-Step 1.5, Azure Speech).*
