# Extending the game

The game has four layers that know little about each other:

| Layer | Folder | Knows about |
| --- | --- | --- |
| Learning core | `src/learn` | subjects, skills, tasks, hints, what comes next. Nothing about bats or 3D. |
| Flight | `src/game` | path, things along it, challenges, points. No drawing, no browser. |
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
4. Write lessons ("Jak na to?") in `src/learn/lessons.ts`.
5. Name it in the `skills` of a level and in one of its challenges.

The star map, the parents' page and the planning of repetitions pick it up by themselves.

## New words, sentences and pages for the Czech tasks

Their material is written down, not calculated. Words and sentences are in `tools/czech/source.mjs` (from there
`node tools/czech/build.mjs` writes `content/words.json`), pages in `content/pages.json`. After a change two checks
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

What a new world needs beyond new levels is a new hero and perhaps a new way of moving. These places
are still written for the bat and would have to be opened up first:

- `src/view/hero.ts` builds the bat, `src/game/looks.ts` lists her clothes.
- `src/view/home.ts` is the picture behind the menus, with the bat above Moon Valley.
- `src/save/save.ts` keeps the flights of one world, and the map in `src/ui` shows its four chapters. A
  choice of worlds belongs in front of it.
- The crew, the flight school, the album and the night patrol in `src/game` are about bats.
- `Komárula`, `Jiskra` and the captains are named in `actors.ts`, `foes.ts` and `hud.ts`.

The learning core needs no change: its state belongs to the child, not to the world, so everything
learned in world 1 counts in world 2. The Night Library could move into another world as it is: its topics, words and
pages know nothing about bats, and `src/game/library.ts` holds what is special about its flights. Ideas for the topics and themes of the next worlds are in the
roadmap of [curriculum.md](curriculum.md).

## Rules worth keeping

- No time limit for thinking, and nothing that can be lost.
- A new kind of task is always taught before it is asked.
- Every hint and solution belongs to the exact task on the screen.
- Whatever costs much time to draw belongs to a quality level (`QUALITY` in `src/view/stage.ts`) and can go
  at any moment. `node tools/slow.mjs --level <id>` shows what a new level does to a weak computer.
- Text on the screen stays short; the exam is about reading, so the text is precise and natural Czech.
