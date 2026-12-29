import { beforeEach, describe, expect, it } from 'vitest';

import { dailyFor, keptAfter, planDaily, planRound, waitingRound } from '../../src/app/post-plan';
import { FixedTasks } from '../../src/dev/fixed-tasks';
import { subjectOf } from '../../src/learn/curriculum';
import { Bot } from '../../src/round/bot';
import { HURRY, LEISURE } from '../../src/round/modes';
import { Round, type RoundSnapshot } from '../../src/round/round';
import type { RoundDef } from '../../src/round/types';
import { bookRound, type PostPause } from '../../src/save/post';
import { newPilot, type Pilot } from '../../src/save/save';

/** What a save looks like after it has been written and read again. */
const stored = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Walks on until `stop` says so, or to the end. Returns every place where the round could have been broken off. */
function walk(round: Round, stop: (kept: RoundSnapshot) => boolean = () => false, explore = false): RoundSnapshot[] {
  const bot = new Bot(round, { think: 0.1, explore });
  const kept: RoundSnapshot[] = [];
  for (let i = 0; i < 60 * 1500 && !round.finished; i++) {
    bot.step();
    for (const event of round.events.splice(0)) {
      const at = keptAfter(round, event);
      if (!at) continue;
      kept.push(stored(at));
      if (stop(at)) return kept;
    }
  }
  return kept;
}

describe('a round that is broken off', () => {
  let pilot: Pilot;
  beforeEach(() => (pilot = newPilot('Eliška')));
  const plan = (options = {}) => {
    const made = planRound(pilot, 'oak', options, 20000);
    if (!made) throw new Error('not open');
    return made;
  };
  const pauseAt = (n: number): PostPause => {
    const round = new Round(plan().def, new FixedTasks(), 'a');
    let left = n;
    const at = walk(round, () => --left === 0).at(-1) as RoundSnapshot;
    return { round: 'oak', mode: 'normal', at };
  };

  it('goes on after the stop with everything that was found, to the end', () => {
    pilot.post.pause = pauseAt(2);
    const { from, def } = plan({ resume: true });
    expect(from).toEqual(pilot.post.pause.at);
    const round = new Round(def, new FixedTasks(), 'b', { from });
    expect(round.body.s).toBeGreaterThan(200);
    expect([round.nuts, round.letters, round.answers, round.streak]).toEqual([from?.nuts, from?.letters, 2, 2]);
    walk(round);
    expect(round.finished).toBe(true);
    expect(round.answers).toBe(9);
  });

  it('can be left after every stop of the main way, but neither in a hollow nor between two tasks', () => {
    const { def } = plan();
    const round = new Round(def, new FixedTasks(), 'a');
    const places = walk(round, () => false, true);
    expect(round.secrets).toEqual([0]);
    expect(places).toHaveLength(def.stretches.filter(({ stop }) => stop).length);
    const starts = (round.ways[0] as (typeof round.ways)[number]).land.path.starts;
    for (const { s } of places.slice(0, -1)) expect(starts).toContain(s);
  });

  it('waits only as long as it fits', () => {
    const pause = pauseAt(1);
    pilot.post.pause = pause;
    expect(waitingRound(pilot)).toBe(pause);
    // The script has changed since then.
    pilot.post.pause = { ...pause, at: { ...pause.at, s: pause.at.s + 7 } };
    expect(waitingRound(pilot)).toBeNull();
    // At the very end there is nothing left to walk.
    pilot.post.pause = { ...pause, at: { ...pause.at, s: 1e5 } };
    expect(waitingRound(pilot)).toBeNull();
    // Other ways to walk open with the first medal.
    pilot.post.pause = { ...pause, mode: 'night' };
    expect(waitingRound(pilot)).toBeNull();
    pilot.post.pause = { ...pause, round: 'eve' };
    expect(waitingRound(pilot)).toBeNull();
  });

  it('begins anew when nobody asks to go on, or when it is walked in another way', () => {
    pilot.post.pause = pauseAt(1);
    expect(plan().from).toBeNull();
    const round = new Round(plan().def, new FixedTasks(), 'a');
    walk(round);
    bookRound(pilot, plan().def, round.result(), 20000);
    expect(pilot.post.pause, 'a finished round has nothing to go on with').toBeNull();
    pilot.post.pause = pauseAt(1);
    expect(plan({ mode: 'mirror', resume: true }).from).toBeNull();
    expect(plan({ resume: true }).from).not.toBeNull();
  });
});

describe('what is walked', () => {
  const finish = (pilot: Pilot): void => {
    const { def } = planRound(pilot, 'oak') as { def: RoundDef };
    const round = new Round(def, new FixedTasks(), 'a');
    walk(round);
    bookRound(pilot, def, round.result(), 20000);
  };

  it('is only what is open', () => {
    const pilot = newPilot('Eliška');
    expect(planRound(pilot, 'eve')).toBeNull();
    expect(planRound(pilot, 'oak', { mode: 'express' })).toBeNull();
    expect(planDaily(pilot)).toBeNull();
    finish(pilot);
    expect(planRound(pilot, 'oak', { mode: 'express' })?.pace).toBe(HURRY);
    expect(planRound(pilot, 'oak', { mode: 'night' })?.night).toBe(true);
    pilot.settings.calm = true;
    expect(planRound(pilot, 'oak')?.pace).toBe(LEISURE);
  });

  it('is the same mail for everybody on one day, and it cannot be broken off', () => {
    const pilot = newPilot('Eliška');
    finish(pilot);
    const plan = planDaily(pilot, 20001);
    expect(plan).toMatchObject({ id: 'daily', mode: 'normal', from: null, day: 20001 });
    expect(plan?.def.id).toBe('daily');
    expect(planDaily(pilot, 20001)).toEqual(plan);
  });

  it('asks in the daily mail only about Czech that has been met, and never in English', () => {
    const pilot = newPilot('Eliška');
    finish(pilot);
    const czech = (): string[] => [
      ...new Set(
        Array.from({ length: 12 }, (_, day) => dailyFor(pilot, 20000 + day)?.round.stretches ?? [])
          .flat()
          .flatMap(({ stop }) => stop?.tasks ?? [])
          .flatMap(({ skills }) => skills)
          .filter((id) => subjectOf(id) === 'czech' && !id.startsWith('read.')),
      ),
    ];
    expect(czech()).toEqual([]);
    const met = { attempts: 3 } as never;
    pilot.learn = { ...(pilot.learn ?? {}), skills: { 'spell.capitals': met, 'spell.iy': met } } as never;
    expect(czech()).toContain('spell.capitals');
    pilot.settings.disabled.push('spell.capitals');
    expect(czech()).not.toContain('spell.capitals');
    pilot.settings.disabled.length = 0;
    pilot.settings.lang = 'en';
    expect(czech()).toEqual([]);
  });
});
