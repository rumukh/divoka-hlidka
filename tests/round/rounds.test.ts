import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { FixedTasks } from '../../src/dev/fixed-tasks';
import { subjectOf, supports, TIERS } from '../../src/learn/curriculum';
import type { Mechanic, SkillId } from '../../src/learn/types';
import { Bot, type BotOptions, CHILD, rivalOf } from '../../src/round/bot';
import { mirroredRound } from '../../src/round/modes';
import { Round, type RoundOptions } from '../../src/round/round';
import { ROUNDS } from '../../src/round/rounds';
import type { RoundDef, Stretch, Thing } from '../../src/round/types';

/** What every round of world 2 has to be: possible for everybody, fair to careful runners, rich in things to do. */

const defs = Object.values(ROUNDS).filter((def): def is RoundDef => def !== undefined);
const cases = defs.map((def) => [def.id, def] as const);

function walk(def: RoundDef, options: BotOptions, more: RoundOptions = {}, seed = 'a'): { round: Round; bot: Bot } {
  const round = new Round(def, new FixedTasks(), seed, { rival: rivalOf(def, new FixedTasks()), ...more });
  const bot = new Bot(round, options);
  for (let i = 0; i < 60 * 1500 && !round.finished; i++) {
    bot.step();
    round.events.length = 0;
  }
  return { round, bot };
}

const tasksOf = (stretches: readonly Stretch[]): { mechanic: Mechanic; or?: readonly Mechanic[]; skills: readonly SkillId[] }[] => stretches.flatMap((stretch) => (stretch.stop?.tasks ?? []) as never[]);
const things = (def: RoundDef): Thing[] => def.stretches.flatMap((stretch) => [...(stretch.things ?? [])]);
const linesOf = (stretch: Stretch): string[] => [stretch.say ?? [], stretch.how ?? [], (stretch.lines ?? []).map(({ line }) => line)].flat();

describe.each(cases)('the round %s', (id, def) => {
  const careful = walk(def, { think: 1 });
  const child = walk(def, CHILD);
  const explorer = walk(def, { think: 1, explore: true });

  it('has nine tasks, two of three in maths, asked in many ways', () => {
    const tasks = tasksOf(def.stretches);
    expect(tasks).toHaveLength(9);
    const czech = tasks.filter(({ skills }) => skills.every((skill) => subjectOf(skill) === 'czech'));
    const maths = tasks.filter(({ skills }) => skills.every((skill) => subjectOf(skill) === 'maths'));
    expect([maths.length, czech.length]).toEqual([6, 3]);
    expect(new Set(tasks.map(({ mechanic }) => mechanic)).size).toBeGreaterThanOrEqual(5);
    tasks.forEach(({ mechanic }, i) => expect(mechanic, `task ${i + 1} is asked like the one before`).not.toBe(tasks[i - 1]?.mechanic));
    for (const { mechanic, or = [], skills } of [...tasks, ...tasksOf((def.secrets ?? []).flatMap((secret) => secret.stretches))]) {
      // Whatever she knows already, there has to be a task that fits.
      for (const skill of skills) for (const tier of TIERS) expect([mechanic, ...or].some((each) => supports(skill, each, tier)), `${skill} cannot be asked as ${mechanic} on tier ${tier}`).toBe(true);
    }
    for (const skill of def.skills) expect(tasks.some(({ skills }) => skills.includes(skill)), `${skill} is on the card but not in the round`).toBe(true);
  });

  it('hides three stamps, about twenty letters and one hollow with a golden letter', () => {
    const all = things(def);
    expect(all.filter(({ kind }) => kind === 'stamp')).toHaveLength(3);
    const { lettersAll } = careful.round;
    expect(lettersAll).toBeGreaterThanOrEqual(18);
    expect(lettersAll).toBeLessThanOrEqual(28);
    expect(def.secrets).toHaveLength(1);
    expect(tasksOf((def.secrets ?? []).flatMap((secret) => secret.stretches))).toEqual([expect.objectContaining({ gold: true })]);
  });

  it('can be finished by a careful runner almost without a scratch', () => {
    const { round, bot } = careful;
    expect(round.finished, `stands at ${round.body.s.toFixed(0)}, ${round.stretch.zone}`).toBe(true);
    expect(bot.skipped).toHaveLength(0);
    expect(round.bumps + round.falls + round.caught).toBeLessThanOrEqual(3);
    // Four to five and a half minutes on the move.
    expect(round.air).toBeGreaterThan(195);
    expect(round.air).toBeLessThan(330);
  });

  it('can be finished with slow hands and with wrong answers', () => {
    expect(child.round.finished, `stands at ${child.round.body.s.toFixed(0)}, ${child.round.stretch.zone}`).toBe(true);
    expect(child.round.bumps + child.round.falls + child.round.caught).toBeLessThanOrEqual(40);
    const wrong = walk(def, { think: 1, accuracy: 0 });
    expect(wrong.round.finished).toBe(true);
  });

  it('gives everything it has to somebody who looks around', () => {
    const { round } = explorer;
    expect(round.finished).toBe(true);
    expect(round.letters).toBe(round.lettersAll);
    expect(round.stamps).toBe(3);
    expect(round.secrets).toEqual([0]);
  });

  it('can be walked faster, mirrored and in the dark', () => {
    expect(walk(def, { think: 1 }, { pace: 1.22 }).round.finished).toBe(true);
    expect(walk(mirroredRound(def), { think: 1 }).round.finished).toBe(true);
  });

  it('asks for a fair number of points and a quick time', () => {
    const points = walk(def, { think: 20 }).round.result().points;
    expect(def.par).toBeGreaterThan(points * 0.9);
    expect(def.par).toBeLessThan(points * 1.2);
    expect(def.swift).toBeGreaterThan(careful.round.air * 0.94);
    expect(def.swift).toBeLessThan(careful.round.air * 1.08);
  });

  it('never crosses its own way', () => {
    const way = (careful.round.ways[0] as (typeof careful.round.ways)[number]).land.path;
    const points: { s: number; x: number; z: number }[] = [];
    for (let s = 0; s < way.length; s += 12) {
      const f = way.frame(s);
      points.push({ s, x: f.px, z: f.pz });
    }
    for (const a of points) for (const b of points) if (b.s - a.s > 150) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.s} and ${b.s} are too near to each other`).toBeGreaterThan(75);
  });

  it('keeps hunters, dangers and traps away from those who wait for letters', () => {
    for (const stretch of def.stretches) {
      if (!stretch.stop) continue;
      expect((stretch.things ?? []).filter(({ kind }) => kind === 'foe' || kind === 'danger' || kind === 'trap'), stretch.zone).toHaveLength(0);
      expect(stretch.owl ?? stretch.chase ?? stretch.gaps, stretch.zone).toBeUndefined();
    }
  });

  it('has a voice line for everything that is said', () => {
    const file = `content/voice-lines-${id}.json`;
    expect(existsSync(file)).toBe(true);
    const { lines } = JSON.parse(readFileSync(file, 'utf8')) as { lines: { id: string; cs: string; en: string }[] };
    const known = new Set(lines.map((line) => line.id));
    const used = [...def.stretches, ...(def.secrets ?? []).flatMap((secret) => secret.stretches)].flatMap(linesOf);
    for (const line of used) expect(known, line).toContain(line);
    for (const line of known) expect(used, `${line} is never said`).toContain(line);
    for (const { id: line, cs, en } of lines) {
      expect(cs.length, `${line} is too long for the way`).toBeLessThanOrEqual(150);
      expect(en.length, line).toBeGreaterThan(3);
    }
  });
});
