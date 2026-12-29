# How the pictures, models and sounds are made

Everything here can be rebuilt from the scripts in `tools`. None of them runs in the build: the
finished files are in `public`.

## Models

Blender 5.2, one script for each group. Every run builds the models from nothing and writes a GLB.

```
blender --background --factory-startup --python tools/blender/cave.py
```

| Script | Writes | Contains |
| --- | --- | --- |
| `hero.py`, `crew.py` | `hero.glb` | the eight bats, their hats, scarves and glasses |
| `bugs.py` | `bugs.glb` | mosquitoes, captains, Komárula, Jiskra |
| `bosses.py` | `bosses.glb` | the captains Bodec, Šplouch and Kudla |
| `kanka.py` | `kanka.glb` | Captain Kaňka |
| `props.py` | `props.glb` | stars, rings, lanterns, gates, the number lock |
| `hazards.py` | `hazards.glb` | everything that turns, rolls, falls, snaps or flies at the bat, and the airships |
| `cave.py`, `pond.py`, `storm.py`, `town.py` | same names | scenery of the chapters |
| `isles.py`, `fleet.py`, `court.py` | same names | flying isles, the ships from inside, Komárula's palace |
| `books.py`, `ink.py`, `den.py` | same names | the Night Library; its paper forest is cut out in the game itself |
| `trees.py`, `leaves.py` | `trees.glb`, `leaves.webp` | trees, bushes, the leaf atlas |

Shared rules, in `lib.py`: one unit is about one metre for a bat, the front looks along -Y in Blender,
colours are vertex colours with ambient occlusion baked in, and the *name* of a material decides how
the game shades it (`src/view/finishes.ts`). UVs follow glTF, so V counts from the top.

Fur, wings, water, sky, clouds and crystals are shaders in `src/view`, not textures.

## Textures

`python tools/textures.py` downloads CC0 scans from Poly Haven, removes large light and dark patches,
makes them tile and packs them. Sources are listed in `public/textures/textures.json`. Files needed
only for authoring are in `tools/source`.

## Pictures

The story pages, portraits, level cards, chapter pictures, album animals and the key art were made with
an image model, using renders of the game's own models as references so that everybody looks the same
as in the game. Every animal of the album was checked against its real markings. Prompts:
`tools/art/story.json` and `tools/art/world.json`. `python tools/art/pack.py <folder>` crops and packs
them. The portraits of the eight bats (`bat-<id>.webp`) are renders from `studio.html`.

The pictures of world 2 (key art, map, story pages, portraits, level cards, desk, stamps) were made in the same way, with
painted design sheets as references. Prompts: `tools/art/post.json`; `then` lists the later passes and repairs of a picture.
Every stamp was compared with its story in `src/round/stamps.ts`.

## Sound

| Part | Made by |
| --- | --- |
| Effects and ambiences | `tools/audio/sfx.py`, `sfx_air.py`, `sfx_duel.py`, `sfx_library.py`, `loops.py`: synthesised from nothing |
| Music | ACE-Step 1.5 run locally, then `tools/audio/music/master.py` for loudness and loop points |
| Voices | Azure Speech, `tools/audio/voices.py`, lines in `content/voice-lines.json` and `voice-lines-<chapter>.json` |

`tools/audio/manifest.py` collects everything in `src/audio/manifest.json`. More in [audio.md](audio.md).

## Looking at the game

The capture tools use an installed Microsoft Edge with the real graphics card. They need the built
game on a local server:

```
npx vite build --outDir .captures/dist
npx vite preview --outDir .captures/dist --port 4342
```

| Tool | What it does |
| --- | --- |
| `node tools/world.mjs [ids]` | flies all flights with the test bot, without pictures and without a server: length, time in the air, how hard for slow hands, fitting `par` and `swift`, and how long one run takes |
| `node tools/journey.mjs` | the whole journey in a few minutes through the real menus: story, 20 flights, everything told between them, a broken-off flight, other ways to fly, the night patrol, an old save |
| `node tools/menus.mjs` | opens every screen as a newcomer, in the middle and after everything, in four sizes and both languages, takes pictures and reports what is cut off or overlaps |
| `node tools/post-menus.mjs` | the same for the menus of world 2, in three sizes; it also walks to every button with the arrow keys |
| `node tools/post-wares.mjs` | takes the pictures of everything in the wardrobe of world 2 from `squirrel.glb` (needs the development server) |
| `node tools/hud.mjs` | shows every instrument of a flight at once (shields, captain, race, chase, banners) and measures whether they get in each other's way |
| `node tools/tour.mjs name --levels pond` | flies through flights and photographs every section, with frame times |
| `node tools/walk.mjs name --steps title,cave` | clicks through the screens and opens tasks |
| `node tools/layout.mjs` | opens tasks of all skills with all hints in several window sizes and reports whatever overlaps or is cut off |
| `node tools/framing.mjs` | steers the hero to all sides during every kind of task and reports what leaves the picture or hides behind a panel |
| `node tools/visible.mjs` | lets the hero wander during every task of the levels and reports answers that he, Jiskra or the scenery cover; `--seed 2` brings other tasks, `--size 844x390` another screen, and `--longest` asks with the longest words that can come up |
| `node tools/clear.mjs` | reports decorations that reach into the way of the hero or into the view of the answers |
| `node tools/calm.mjs` | plays the levels and reports every frame in which the camera or the hero jumps |
| `node tools/fingers.mjs` | solves every task of the cave and of the first flight of the library with real touches on a tablet and two phones (the bot flies in between), turns the screen upright and back, and reports texts about keys and anything cut off |
| `node tools/pad.mjs` | presses every key of the number pad with a real mouse and finger, types on an English and a Czech keyboard, and answers again right after a mistake |
| `node tools/gamepad.mjs` | starts the game for the first time and uses nothing but a gamepad: story, flight, pause in the middle of a task, settings, wardrobe, every menu |
| `node tools/fair.mjs` | compares the visible shape of every obstacle with the shape the bat collides with |
| `node tools/play.mjs` | plays the whole world in real time with keyboard, mouse, gamepad and touch and reports errors, voices that a lesson cuts off, and frame times; `--base` plays the published game instead |
| `node tools/trouble.mjs` | lets the connection, the sound files, the graphics card, the storage and the voice for reading aloud fail, opens the game twice, and looks at what the player sees |
| `node tools/listen.mjs` | records what comes out of the loudspeaker while the bot plays and measures peaks and how far the voices stand out |
| `node tools/slow.mjs` | plays with the graphics drawn by the processor, about as slow as an old laptop, and reports how smooth it is and which quality the game chooses; `--real` uses the real card |
| `node tools/profile.mjs pond:70` | shows what a frame costs, part by part |

With `npm run dev` there are two more pages. `studio.html?show=hero` shows the hero alone, `?show=crew`
all eight bats, `?show=hats` and the like the wardrobe. `fly.html?level=cave&s=600` shows any place of a
level, and `fly.html?level=gallery&show=wall.web&far=45` one kind of obstacle on its own, with `&dark=1` as
in a dark flight. All looks are listed in `src/dev/gallery.ts`.
