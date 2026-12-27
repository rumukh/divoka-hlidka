import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { chaptersDone, corners, onward } from '../../src/app/journey';
import { Random } from '../../src/core/rng';
import { measure, MOST } from '../../src/game/progress';
import type { Measure } from '../../src/game/progress';
import { LEVEL_IDS } from '../../src/game/types';
import { Learner } from '../../src/learn';
import { subjectOf } from '../../src/learn/curriculum';
import { levelOpen, moonlight, nextLevel, perksOf, SaveStore, stones } from '../../src/save/save';

/**
 * A save written by the published game before there was any Czech in it, with everything that game read out
 * of it: medals, stones, stars, bats and a flight that was broken off. She must find all of it again.
 */
const before = JSON.parse(readFileSync(new URL('fixtures/save-before-czech.json', import.meta.url), 'utf8')) as {
  day: number;
  save: { pilots: Record<string, unknown>[] };
  seen: Record<string, unknown> & { measures: Record<string, number>; most: Record<string, number>; skills: Record<string, unknown>[] };
};

describe('a save from before Czech', () => {
  const pilot = SaveStore.parse(JSON.stringify(before.save))!.pilots[0]!;
  const { day, seen } = before;

  it('is read without losing anything', () => {
    type Stored = { levels: Record<string, { air: number }>; tally: Record<string, number>; album: string[]; feats: string[] };
    const stored = structuredClone(before.save.pilots[0]) as unknown as Stored;
    // Reading has always tidied up a little: parts of a second, counters at zero, the order of collections.
    for (const level of Object.values(stored.levels)) level.air = Math.floor(level.air);
    for (const [name, count] of Object.entries(stored.tally)) if (count === 0) delete stored.tally[name];
    const read = JSON.parse(JSON.stringify(pilot)) as Stored;
    for (const each of [stored, read]) {
      each.album.sort();
      each.feats.sort();
    }
    expect(read).toMatchObject(stored);
  });

  it('counts for the same goals', () => {
    for (const [name, value] of Object.entries(seen.measures)) expect(measure(pilot, name as Measure), name).toBe(value);
    for (const [name, value] of Object.entries(seen.most)) expect(MOST[name as keyof typeof MOST], name).toBe(value);
    expect(moonlight(pilot)).toBe(seen.moon);
    expect(stones(pilot)).toBe(seen.stones);
    expect(perksOf(pilot)).toEqual(seen.perks);
  });

  it('goes on where she left', () => {
    expect(nextLevel(pilot)).toBe(seen.next);
    expect(LEVEL_IDS.filter((id) => levelOpen(pilot, id))).toEqual(seen.open);
    expect(onward(pilot)).toEqual(seen.onward);
    expect(chaptersDone(pilot)).toEqual(seen.chapters);
    expect([...corners(pilot, day - 1)]).toEqual(seen.corners);
  });

  it('knows what she has learned, and has nothing to say about Czech', () => {
    const learner = new Learner(pilot.learn ?? undefined, { disabled: pilot.settings.disabled, maxTier: 3 }, new Random('view'), day);
    expect(learner.view().filter((view) => view.attempts > 0)).toEqual(seen.skills);
    expect(learner.view().filter(({ skill }) => subjectOf(skill) === 'czech').every(({ status, disabled }) => status === 'new' && !disabled)).toBe(true);
    expect(learner.comingBack()).toEqual([]);
    expect(learner.readPages()).toEqual([]);
    // The state itself does not change by being read.
    expect(learner.state).toEqual((before.save.pilots[0] as { learn: unknown }).learn);
  });
});
