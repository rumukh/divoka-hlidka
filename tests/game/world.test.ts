import { describe, expect, it } from 'vitest';

import { PATIENCE } from '../../src/app/speaker';
import manifest from '../../src/audio/manifest.json';
import { FlightPath } from '../../src/core/path';
import { Random } from '../../src/core/rng';
import { FixedTasks } from '../../src/dev/fixed-tasks';
import { Bot, type BotOptions, CHILD } from '../../src/game/bot';
import { Flight, STEP } from '../../src/game/flight';
import { LEVELS } from '../../src/game/levels';
import { CRUMBLY, OBSTACLES } from '../../src/game/obstacles';
import { ALL_LEVELS, type ChapterId, type LevelDef, LEVEL_IDS, type LevelId, LIBRARY, PLACES, type Section } from '../../src/game/types';
import type { FlightResult } from '../../src/game/types';
import { GENERATORS, LESSONS, SKILL_INFO } from '../../src/learn';
import { subjectOf, TIERS } from '../../src/learn/curriculum';
import { type Lesson, SKILLS } from '../../src/learn/types';

/**
 * What every finished flight of the world has to be: long enough, hard enough for its chapter but
 * never unfair, full of things to do, and with a secret. A flight counts as finished as soon as its
 * script has a real number for `swift`. `node tools/world.mjs` prints all these numbers.
 */
const FINISHED = ALL_LEVELS.filter((id) => LEVELS[id].swift < 900);

/** Blows and stings that slow hands suffer in one flight, on average: at least and at most. */
const HARD: Record<ChapterId, readonly [number, number]> = { cave: [2, 8], pond: [2.5, 9], town: [3.5, 11], storm: [4.5, 13], library: [2.5, 9] };
/** Nobody has seen a flight before the first one. */
const FIRST = [0.5, 5] as const;

function fly(level: LevelDef, options: BotOptions, seed: string): FlightResult {
  const flight = new Flight(level, new FixedTasks(), seed);
  const bot = new Bot(flight, options);
  for (let i = 0; i < 60 * 60 * 15 && !flight.finished; i++) {
    flight.step(bot.next(STEP));
    flight.events.length = 0;
  }
  expect(flight.finished).toBe(true);
  return flight.result();
}
const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / list.length;
const hits = (r: FlightResult): number => r.crashes + r.stings;
const isTask = (s: Section): boolean => (s.challenges?.length ?? 0) > 0;

describe.each(FINISHED)('finished flight %s', (id) => {
  const level = LEVELS[id];
  const path = new FlightPath(level.sections, level.start);
  const careful = ['a', 'b', 'c'].map((seed) => fly(level, { think: 20 }, seed));

  it('lasts about four minutes in the air and has its tasks', () => {
    const air = mean(careful.map((r) => r.air));
    expect(air).toBeGreaterThan(id === 'cave' ? 180 : 200);
    expect(air).toBeLessThan(290);
    expect(careful[0]?.answers).toBeGreaterThanOrEqual(7);
    expect(careful[0]?.answers).toBeLessThanOrEqual(9);
    // The badge for quick ones asks for about the pace of a good pilot.
    expect(level.swift).toBeGreaterThan(air * 0.94);
    expect(level.swift).toBeLessThan(air * 1.06);
  });

  it('lets a careful pilot through, and is a real test for slow hands', () => {
    expect(mean(careful.map(hits))).toBeLessThanOrEqual(2);
    const child = mean(['a', 'b', 'c', 'd', 'e', 'f'].map((seed) => hits(fly(level, CHILD, seed))));
    const [least, most] = id === 'cave' ? FIRST : HARD[level.chapter];
    expect(child).toBeGreaterThanOrEqual(least);
    expect(child).toBeLessThanOrEqual(most);
  });

  it('lets a determined hunter catch well over half of the mosquitoes', () => {
    const share = mean(['a', 'b'].map((seed) => fly(level, { hungry: true }, seed)).map((r) => r.bugs / r.bugsTotal));
    expect(share).toBeGreaterThan(0.62);
  });

  it('has a secret passage that can be found and that comes back', () => {
    expect(level.secrets).toHaveLength(1);
    const r = fly(level, { explore: true }, 'a');
    expect(r.secrets).toEqual([0]);
    expect(r.answers).toBeGreaterThanOrEqual(careful[0]?.answers ?? 0);
  });

  it('is full of things to do: something to catch and something to dodge all the time, in many ways', () => {
    const kinds = new Set<string>();
    level.sections.forEach((section, i) => {
      const spawn = section.spawn ?? [];
      for (const s of spawn) if (OBSTACLES.has(s.kind as never)) kinds.add(`${s.kind}${'move' in s && s.move ? '~' : ''}${'rush' in s && s.rush ? '>' : ''}${'cross' in s && s.cross ? '<' : ''}`);
      if (isTask(section) || section.length < 200) return;
      const places = [0, ...spawn.map((s) => s.at).sort((a, b) => a - b), section.length];
      for (let k = 1; k < places.length; k++) expect((places[k] as number) - (places[k - 1] as number), `nothing at ${places[k - 1]} in part ${i} (${section.zone})`).toBeLessThan(110);
      const after = level.sections[i - 1];
      if (after && isTask(after)) for (const s of spawn) if (OBSTACLES.has(s.kind as never)) expect(s.at, `${s.kind} right after a task, part ${i}`).toBeGreaterThanOrEqual(36);
    });
    expect([...kinds].length, [...kinds].join(' ')).toBeGreaterThanOrEqual(id === 'cave' ? 4 : 5);
  });

  it('lets everybody finish before a lesson or the results come, and explains a task when its question is there', () => {
    // Every task is new here, so this holds for every child.
    class Newcomer extends FixedTasks {
      override lessonDue(): Lesson {
        return LESSONS[0] as Lesson;
      }
    }
    const flight = new Flight(level, new Newcomer(), 'lessons');
    const bot = new Bot(flight, { explore: true });
    const how = new Set([level.sections, ...(level.secrets ?? []).map((s) => s.sections)].flat().flatMap((s) => [s.how ?? []].flat()));
    const said: string[] = [];
    let [time, free, longest, last] = [0, 0, 0, ''];
    const wait = (): void => {
      if (free - time > longest) [longest, last] = [free - time, said.at(-1) ?? ''];
      time = Math.max(time, free);
    };
    while (!flight.finished) {
      if (flight.challenge?.lesson) {
        const { how: explained = [] } = flight.level.sections[flight.path.section(flight.s)] as Section;
        for (const line of flight.way > 0 ? [] : [explained].flat()) expect(said, `${line} before the lesson`).not.toContain(line);
        // The bot is through with the lesson at once, but nobody has spoken into it.
        wait();
      }
      // As fast as anybody can fly: that leaves the least time for words.
      flight.step({ ...bot.next(STEP), turbo: true });
      time += STEP;
      for (const event of flight.events.splice(0)) {
        if (event.type === 'say') {
          said.push(event.line);
          free = Math.max(free, time) + manifest.voice[event.line as 'l1.captain'].duration + 0.35;
          // An answer is always praised or comforted at once.
        } else if (event.type === 'answer') free = time + 3;
      }
    }
    wait();
    for (const line of how) expect(said).toContain(line);
    expect(longest, last).toBeLessThan(PATIENCE - 1);
  });

  it('never leads the way back into itself', () => {
    const step = 20;
    const points = Array.from({ length: Math.floor(path.length / step) }, (_, i) => ({ ...path.frame(i * step) }));
    let nearest = Infinity;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 12; j < points.length; j++) {
        const [a, b] = [points[i] as (typeof points)[number], points[j] as (typeof points)[number]];
        nearest = Math.min(nearest, Math.hypot(a.px - b.px, a.pz - b.pz));
      }
    }
    expect(nearest).toBeGreaterThan(70);
  });
});

describe('the world', () => {
  it('has a captain at the end of every chapter and of the library', () => {
    for (const chapter of PLACES) {
      const last = LEVELS[chapter.levels.at(-1) as LevelId];
      if (!FINISHED.includes(last.id as never)) continue;
      const fights = last.sections.filter((s) => s.foe);
      expect(fights.length, last.id as string).toBeGreaterThan(1);
      expect(last.sections.flatMap((s) => s.challenges ?? []).filter((c) => c.final)).toHaveLength(1);
      expect(fly(last, {}, 'fight').foes).toBe(1);
    }
  });

  it('asks about every skill at least four times in one run', () => {
    const count = new Map<string, number>();
    for (const id of LEVEL_IDS) for (const s of LEVELS[id].sections) for (const c of s.challenges ?? []) count.set(c.skills[0] as string, (count.get(c.skills[0] as string) ?? 0) + 1);
    for (const [skill, n] of count) expect(n, skill).toBeGreaterThanOrEqual(4);
    expect(count.size).toBe(23);
  });

  it('asks about every Czech topic at least four times in one run of the library, and reads one page in each flight', () => {
    const count = new Map<string, number>();
    for (const id of LIBRARY.levels) {
      const tasks = LEVELS[id].sections.flatMap((s) => s.challenges ?? []);
      for (const c of tasks) count.set(c.skills[0] as string, (count.get(c.skills[0] as string) ?? 0) + 1);
      expect(tasks.filter((c) => c.skills[0] === 'read.facts'), id).toHaveLength(2);
      expect(tasks.filter((c) => c.skills[0] === 'read.whole'), id).toHaveLength(1);
      // Only lanterns, gates, swarms and tunnels can carry words.
      for (const c of tasks) expect(['pick', 'gates', 'hunt', 'tunnel']).toContain(c.mechanic);
    }
    for (const [skill, n] of count) expect(n, skill).toBeGreaterThanOrEqual(4);
    expect([...count.keys()].sort()).toEqual(['grammar.kinds', 'read.facts', 'read.whole', 'spell.first', 'spell.letters', 'spell.second', 'words.family', 'words.meaning']);
  });

  it('lets everybody in the library finish: nothing is still being said when a task begins', () => {
    // Half a second later a lesson or a page may open, and then every voice is cut off.
    for (const id of LIBRARY.levels) {
      const flight = new Flight(LEVELS[id], new FixedTasks(), 'page');
      const bot = new Bot(flight, {});
      let [time, free, last, pages] = [0, 0, '', 0];
      while (!flight.finished) {
        flight.step(bot.next(STEP));
        time += STEP;
        for (const event of flight.events.splice(0)) {
          if (event.type === 'say') {
            // Lines wait for each other.
            free = Math.max(free, time) + manifest.voice[event.line as 'books.page'].duration + 0.35;
            last = event.line;
          } else if (event.type === 'challenge' && event.phase === 'start') {
            const { foe, challenges } = LEVELS[id].sections[flight.path.section(flight.s)] as Section;
            // In a duel the captain may talk into the question. Nothing new is asked there.
            if (foe) continue;
            expect(free, `${last} before "${flight.challenge?.task.prompt.cs}"`).toBeLessThan(time + 0.9);
            // What is said about a page comes shortly before it.
            if (challenges?.some((c) => c.skills[0]?.startsWith('read.')) && /\.(page|whole)$/.test(last)) pages++;
          }
        }
      }
      expect(pages, id).toBeGreaterThanOrEqual(2);
    }
  });

  it('has room for long words in the secret passages of the library, where walls stand right beside the way', () => {
    for (const id of LIBRARY.levels) {
      const sections = (LEVELS[id].secrets ?? []).flatMap((secret) => secret.sections);
      const tasks = sections.filter(isTask);
      expect(tasks, id).toHaveLength(1);
      // Three lanterns with the longest words. It is already as wide as this when they come into sight.
      for (const section of tasks) for (const near of [section, sections[sections.indexOf(section) - 1]]) expect(near?.width, id).toBeGreaterThanOrEqual(9.8);
      for (const { mechanic, maxTier = 3 } of tasks.flatMap((s) => s.challenges ?? [])) {
        // Any topic can come here, because another one takes the place of one that is switched off.
        for (const skill of SKILLS.filter((id) => subjectOf(id) === 'czech')) {
          for (const tier of TIERS.filter((t) => t <= maxTier && SKILL_INFO[skill].mechanics[t].includes(mechanic))) {
            for (let i = 0; i < 40; i++) {
              const task = GENERATORS[skill](tier, mechanic, new Random(`room ${i}`));
              const words = 'options' in task ? task.options.filter(({ label }) => label.length > 3) : [];
              expect(words.length, `${skill} ${tier}`).toBeLessThanOrEqual(3);
            }
          }
        }
      }
    }
  });

  it('lets those who have learned the strong dash burst something in every flight of the library', () => {
    for (const id of LIBRARY.levels) {
      const soft = LEVELS[id].sections.flatMap((s) => s.spawn ?? []).filter((thing) => 'look' in thing && CRUMBLY.has(thing.look ?? ''));
      expect(soft.length, id).toBeGreaterThan(20);
    }
  });
});
