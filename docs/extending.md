# Extending the game

The game has four layers that know little about each other:

| Layer | Folder | Knows about |
| --- | --- | --- |
| Learning core | `src/learn` | skills, tasks, hints, what comes next. Nothing about bats or 3D. |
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

1. Add its id to `SKILLS` in `src/learn/types.ts`.
2. Describe it in `src/learn/curriculum.ts`: name, strand, goals and class of each tier, the exam
   tasks it leads to, and the mechanics it supports.
3. Write its generator and register it in `src/learn/generators/index.ts`.
4. Write lessons ("Jak na to?") in `src/learn/lessons.ts`.
5. Name it in the `skills` of a level and in one of its challenges.

The star map, the parents' page and the planning of repetitions pick it up by themselves.

## A new level

1. **Script** in `src/game/levels`. A level is a list of sections; each bends the path (`turn` in
   degrees, `rise` in units), sets the flight corridor (`width`, `height`) and lists what lies along it.
   `cave.ts` is a good example. Add the id to `LevelId` and `LEVEL_IDS` in `src/game/types.ts` and the
   script to `levels/index.ts`.
2. **Scenery** in `src/view/scenes`: a class that extends `LevelScenery`, places models along the
   path and turns the `look` of obstacles into models. Register it and its model groups in
   `scenes/index.ts`. Decorations stay out of the way of the hero and of the view to the answers:
   `inTheWay` measures one, and `node tools/clear.mjs` checks the finished level.
3. **Sounds**: name music, ambience and voice lines; the lines live in `content/voice-lines.json`.
4. **Medals**: `par` is what a careful pilot reaches who knows everything but takes his time. Leave a
   guess first; the test "gives platinum to a careful pilot" tells you when it does not fit.
5. A card picture `public/img/level-<id>.webp`.

`npm test` proves that the level can be finished, also by a child who answers everything wrong and by
one who never touches the controls, that every obstacle leaves a way around, and that nothing worth
catching lies outside the corridor.

## A new world

What a new world needs beyond new levels is a new hero and perhaps a new way of moving. These places
are still written for the bat and would have to be opened up first:

- `src/view/hero.ts` builds the bat, `src/game/looks.ts` lists her clothes.
- `src/view/home.ts` is the picture behind the menus, with the bat above Moon Valley.
- `src/save/save.ts` keeps the levels of one world, and `levelsScreen` in `src/ui/screens.ts` shows
  one row of them. A choice of worlds belongs in front of it.
- `Komárula`, `Jiskra` and the captains are named in `actors.ts`, `boss.ts` and `hud.ts`.

The learning core needs no change: its state belongs to the child, not to the world, so everything
learned in world 1 counts in world 2. Ideas for the topics and themes of the next worlds are in the
roadmap of [curriculum.md](curriculum.md).

## Rules worth keeping

- No time limit for thinking, and nothing that can be lost.
- A new kind of task is always taught before it is asked.
- Every hint and solution belongs to the exact task on the screen.
- Whatever costs much time to draw belongs to a quality level (`QUALITY` in `src/view/stage.ts`) and can go
  at any moment. `node tools/slow.mjs --level <id>` shows what a new level does to a weak computer.
- Text on the screen stays short; the exam is about reading, so the text is precise and natural Czech.
