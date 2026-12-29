# Extending the game

The game has four layers that know little about each other:

| Layer | Folder | Knows about |
| --- | --- | --- |
| Learning core | `src/learn` | subjects, skills, tasks, hints, what comes next. Nothing about bats or 3D. |
| Flight | `src/game`, on foot `src/round` | path, things along it, challenges, points. No drawing, no browser. |
| View | `src/view` | how a flight looks. |
| Application | `src/app`, `src/ui`, `src/audio`, `src/save` | screens, input, sound, saving. |

The first two run in plain Node, which is why the tests can fly whole levels in a second.

## A new task for an existing skill

Each skill has a generator in `src/learn/generators`. A generator gets a tier, a mechanic and a random
source, and returns a task with its story, options, hints and solution in both languages. Add a new
sentence pattern there. `tests/learn` runs every generator with many seeds and solves the Czech text
independently (`tests/learn/truth.ts`), so a new pattern usually needs a rule there too.

## A new skill

1. Add its id to `SKILLS` in `src/learn/types.ts`. The strand before the dot belongs to a subject
   (`STRAND_INFO` in `curriculum.ts`); each subject has its own strength, history and sky of stars.
2. Describe it in `src/learn/curriculum.ts`: name, strand, goals and class of each tier, the exam
   tasks it leads to, and the mechanics it supports. A skill made of single facts, such as spelling, also says
   how many different `words` have to be right; its generator then names the word of a task as `item`.
3. Write its generator and register it in `src/learn/generators/index.ts`.
4. Write lessons ("Jak na to?") in `src/learn/lessons.ts`, those of world 2 in `lessons-post.ts`.
5. Name it in the `skills` of a level and in one of its challenges.

A skill that belongs to a later world is wrapped in `later(…)` in `curriculum.ts`; world 1 never asks for it.

The star map, the parents' page and the planning of repetitions pick it up by themselves.

## Other stories for an old skill

A generator learns from `wish.world` where its story takes place: `atPost(wish)` in `generators/cast.ts` is true at the post
office of world 2, and the generator then chooses from a second list of people, things and places. Without a wish everything
has to stay as it was, with the same random numbers in the same order, because a seed has to bring the same task tomorrow.

## A new kind of picture

1. Add it to the figures in `src/learn/types.ts`, as data: what is in the picture, not how it looks.
2. Draw it in `src/ui/figure.ts`, light ink on dark blue, readable at a width of 220 pixels.
3. Say in `checkFigure` in `tests/learn/checks.ts` what has to be true of it, and let the solvers read the numbers from it
   (`truth.ts`, for world 2 `truth-post.ts` and `truth-plan.ts`). `drawings.test.ts` measures whether the names and lengths in a
   drawing can be read.

## New words, sentences and pages for the Czech tasks

Their material is written down, not calculated. Words and sentences are in `tools/czech/source.mjs` (from there
`node tools/czech/build.mjs` writes `content/words.json`), pages in `content/pages.json`. World 2 has files of its own:
`source-post.mjs`, `build-post.mjs`, `content/post-words.json` and `content/letters.json`. After a change two checks
belong to it, because no test can know whether Czech is right: `tools/czech/check.py` asks a dictionary, and
`tools/czech/blind.mjs` makes question sheets for a second reader who does not see our answers. The tests fail as long as a
page is not the one that was read. [curriculum-czech.md](curriculum-czech.md) explains the rules for fair tasks.

## A new flight

1. **Script** in `src/game/levels`. A flight is a list of sections; each bends the path (`turn` in
   degrees, `rise` in units), sets the flight corridor (`width`, `height`) and lists what lies along it.
   `src/game/types.ts` describes everything a script can say: obstacles that stand, swing, rush, cross
   or burst out, wind, chases, races, attacks of a boss, secret passages. `levels/kit.ts` has building
   blocks for the usual patterns (slalom, walls with openings, jaws, geysers…) which also lay the
   stardust that shows the safe way. `rapids.ts` is a good example. Add the id to `LevelId` and
   `CHAPTERS` in `src/game/types.ts` and the script to `levels/index.ts`.
   In a secret passage the walls stand right beside the way, and a word needs much more room than a number: three
   lanterns with words want a `width` of 9.8, already in the action before the task. `node tools/visible.mjs --longest`
   asks with the longest words that can come up.
2. **Scenery** in `src/view/scenes`: a class that extends `LevelScenery`, places models along the
   path and turns the `look` of posts, beams, balls and falling things into models (`obstacle`). Walls,
   rings, wheels and jets are drawn by `src/view/hazards.ts`; a scenery may overrule that for its own
   place with `hazard` (its own model), `wallStyle` (material and size of walls) and `floorAt` (where
   geysers and smoke rise from). Register it and its model groups in `scenes/index.ts`.
   Zones may come in any order and more than once, because the night patrol shuffles the parts of a
   flight. Decorations stay out of the way of the hero and of the view to the answers: `inTheWay`
   measures one, and `node tools/clear.mjs` checks the finished flight. `node tools/fair.mjs --levels <id>`
   compares what one sees of every obstacle with what hits: no invisible walls, no harmless solid things.
3. **Sounds**: name music, ambience and voice lines; the lines live in `content/voice-lines.json` and,
   for the chapters, in `content/voice-lines-<chapter>.json`. Lessons, pages and the results wait until nobody is
   speaking any more, and so does the child. So a task says little on arrival (`say`, at most six seconds); what explains
   the task itself goes into `how` and is said when the question is there, after the lesson. The last line of a flight
   should be over a moment after its end. What an obstacle sounds like when it strikes, lands or bursts stands in
   `src/app/soundtrack.ts`; the scenery adds only sounds of its own (a flock that flies up), or else things are heard twice.
4. **Numbers**: `node tools/world.mjs <id>` flies it with the test bot, prints how long and how hard it
   is, and proposes `par` (for the medals) and `swift` (for the badge of the quick ones). As long as
   `swift` is 999 the flight counts as unfinished and the gates below are not asked.
5. A card picture `public/img/level-<id>.webp`.

`npm test` proves that the flight can be finished, also by a child who answers everything wrong and by
one who never touches the controls, that every obstacle leaves a way, and that nothing worth catching
lies outside the corridor. `tests/game/world.test.ts` holds what every finished flight has to be: about
four minutes in the air, a real test for slow hands but fair to careful ones, something to do every few
seconds, at least five kinds of obstacles, mosquitoes that can be caught, a secret passage, and a way
that never crosses itself.

## A round of world 2

A round is a script in `src/round/rounds`, a scenery in `src/view/round/scenes`, voice lines in `content/voice-lines-<id>.json`
and a card `public/img/post-level-<id>.webp`. `oak` is the example for all of them. Everything about rules, story and look is in
[world-2.md](world-2.md).

**The script** (`src/round/types.ts` says what there is, `rounds/kit.ts` has building blocks). A round is a list of stretches; each bends
the way (`turn` in degrees), has a width to each side and heights (`land`), and lists its things. `at` is the distance from the start of
the stretch, `x` goes to the right, `y` is the height above the ground at its start; `low(…)` counts from the ground right below instead.

- What she can do: run 11.5 units in a second; jump 3.3 high and 9 far, comfortably 2.5 and 6; reach an edge 1.2 above that; climb 7.6
  units in a second; glide three units for each unit of height (`glide()` refuses anything that cannot work). A rising draft lifts a
  glider with `lift` minus 4; to pass through one she needs a `lift` of about 14 over 26 units.
- **Nuts are the way**, for the child and for the bot, in the order of the script. Letters, stamps and the hollow stand in the script where
  one comes to them. `side(…)` leads away to something hidden, and back again. Cones lie on the trail before the first thing that needs one.
- Over water and depth there is always a second, low way for those who come down too early, and a place where one can climb up again.
- A stop (`stop(…)`) is level, 12 wide and free of danger; on something built it has to reach at least 7.6 to the right, because whoever gets
  the letter stands there. What she says or hears on the way are ids of voice lines: `say` at the start (one or two short sentences;
  at a stop it is the one who gets the letter who speaks), `lines` on the way, `how` together with the question. Lines wait for each
  other, and a quick runner covers 70 units while one of six seconds is spoken: what helps has to stand well before the place it is
  about, and what is only fun gets `free: true` and is left out when somebody is still speaking. `hum` lets a loop go on in a part.
- Hunters walk between the places of their `beat` and see 14 to 18 units ahead; there is always something to hide in, to climb, or a way
  around. Burt can only be left behind up in a tree or with a cone.
- `call: { …, again: true }` sends something back to its place when she has fallen before its goal. Whoever jumps from something that drives
  keeps its speed. A danger with `run: { …, grow }` gets bigger on its way.
- A way that is not on the ground gets `country` (the height of the ground below it) and a `deck` for the picture. Hollows lie on a way of
  their own.

**The scenery** is a class that extends `RoundScenery`. The base makes the country, everything she stands on, dangers, drafts, light, sky and
weather from a description (`RoundLook`); the class adds what is beside the way.

- Every `look` in the script needs a picture: `PIECES` in `pieces.ts`, `DANGERS` in `things.ts`, or a maker of the round's own in
  `pieces` and `dangers`. The origin of a piece is the middle of its upper side, -Z runs along the way, and it fills its solid exactly at the
  top: whoever stands at the edge must not seem to float, and nothing solid may be missing in the picture. Shapes are built with
  `shapes.ts` (`skin`, `bough`, `turned`, `board`, `cushion`…) and joined to few meshes; models of the library come through `put`, `wood`,
  `border` and are drawn together.
- `moods` give each zone its light: sun, haze, sky, and a little grading. `answers` dresses the answers (`autumn`, `town`, `winter`).
  `chasers` and `rides` bring whatever comes from behind and whatever she rides on. `cue` and `event` make things happen.
- `climate: { snow: true }` puts snow on everything that faces up, `{ wet: true }` makes it wet with puddles; `G.uSnow` and `G.uWet` say how
  much of it.
- Winter has its own box of bricks: moods, season and ground in `winter.ts`, and trees, houses, dangers, animals and small things in
  `winter-*.ts`; frozen lakes that mirror the wood in `ice.ts`, snow in the air in `powder.ts`, footprints and grooves in `snow-marks.ts`,
  mountains in `mountains.ts`, a sea of clouds in `clouds.ts`. `StillParts` draws neighbours that never move as one.
- The town has one, too: `town.ts` puts up rows of houses (`Town.row`, `behind`, `house`), street lamps, light on the ground (`lightPools`) and the
  land around (`FarLand`), painted for a time of the day (`MARKET_DAY`, `DUSK`, `RAINY`, `CHRISTMAS`); `repaint` gives the next quarter other houses
  and colours. Stalls, goods, flowers and lampions are in `market.ts`, people in `market-people.ts`, pigeons in `pigeons.ts`.
- Nothing may stand between the camera and the way or in front of answers: `free()` knows where there is room.
- Models and surfaces that the scenery needs stand in `NEEDS` in `scenes/index.ts`, the class in `MAKERS`.

**Checks.** `node tools/rounds.mjs <id>` walks the round without pictures: length, time, blows, nets and falls of a careful runner and of slow
hands, what an explorer finds and what stays behind, and numbers for `par` and `swift`; `--trace` shows the way of a bot. `walk.html`
(see `src/dev/walk.ts`) shows any place of a round. `tests/round/rounds.test.ts` holds what every round has to be: nine tasks, three of them
Czech, in at least five ways; three stamps, about twenty letters, one hollow; three and a half to five minutes on the move for a careful
runner, almost without a scratch; possible with slow hands, wrong answers, at a higher pace and mirrored; everything can be found; the way
never crosses itself.

## A new obstacle or attack

Where an obstacle is at a moment and how near somebody is to it is decided in one place,
`src/game/obstacles.ts`. The flight asks it about now, the bot about the next second, and the view draws
with the same functions, so that what hits is what is seen. Attacks of a boss live in `duel.ts`. A new
kind needs its geometry there, a branch in `Flight.place`, a drawing in `hazards.ts`, and a test in
`tests/game/hazards.test.ts`; the bot learns it by itself.

## A new bat, skill, badge, feat or animal

These are plain lists in `src/game`: `crew.ts`, `school.ts`, `badges.ts`, `feats.ts`, `album.ts`,
`modes.ts`. Goals are numbers of things that `progress.ts` can measure; add a new `Measure` there when
none fits. `settle` in `src/save/save.ts` finds out what is new after each flight.

## A new world

World 2 shows how it goes. A world has a way of moving of its own, and nearly everything else follows from that:

| What | World 1 | World 2 |
| --- | --- | --- |
| Rules, scripts, crew, course, album, feats, daily mode, without any picture | `src/game` | `src/round` |
| Pictures | `src/view` | `src/view/round`, on top of the stage, light, water, sparks and surfaces of `src/view` |
| One level after another, in the browser | `src/app/game.ts` | `src/app/post-run.ts` and `post-world.ts`, loaded when somebody goes there |
| Menus | `src/ui` | `src/ui/post-*.ts`, opened by `src/app/post-office.ts` |
| What is kept | `src/save/save.ts` | `src/save/post.ts`, a part of its own in the same saved game (`pilot.post`) |

Shared by both are the browser, sound, voices, settings and players (`src/app/game.ts`), how an answer is judged and what it is worth
(`src/game/judge.ts`), the instruments around a task (`src/ui/board.ts`), and the learning core. To add a world:

1. Write down its rules, look and story in one page, as in [world-2.md](world-2.md), and paint the levels before building them.
2. Its new skills get `world: 3` (`later(…)` in `src/learn/curriculum.ts`), and `WorldNumber` grows. Old skills go on by themselves; if the
   stories of world 1 do not fit there, a generator looks at `wish.world`. New texts to read are a book of their own in `pages.ts`.
3. Build the engine with a bot and its tests first, then one level with everything in it, and only then the others.
4. `Game.toWorld` opens it, `post-door.ts` is the door between the titles, `pilot.world` remembers where the child was.

The learning state belongs to the child, not to the world: everything learned in one world counts in the next. Ideas for the topics and themes of
the next worlds are in the roadmap of [curriculum.md](curriculum.md).

## Rules worth keeping

- No time limit for thinking, and nothing that can be lost.
- A new kind of task is always taught before it is asked.
- Every hint and solution belongs to the exact task on the screen.
- Whatever costs much time to draw belongs to a quality level (`QUALITY` in `src/view/stage.ts`) and can go
  at any moment. `node tools/slow.mjs --level <id>` shows what a new level does to a weak computer.
- Text on the screen stays short; the exam is about reading, so the text is precise and natural Czech.
