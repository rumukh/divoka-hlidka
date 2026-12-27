import { describe, expect, it } from 'vitest';

import { ALBUM } from '../../src/game/album';
import { FEATS } from '../../src/game/feats';
import { LEVELS } from '../../src/game/levels';
import type { LevelId } from '../../src/game/types';
import { newPilot } from '../../src/save/save';
import { hint } from '../../src/ui/album';
import { inOrder } from '../../src/ui/feats';

describe('the list of feats', () => {
  it('begins with new ones, goes on with those that are nearly done, and ends with the old ones', () => {
    const pilot = newPilot('Blesk');
    pilot.feats = ['first', 'gold1'];
    pilot.tally = { bugs: 190, near: 6 };
    const order = inOrder(pilot, (id) => id === 'gold1').map((f) => f.id);
    expect(order).toHaveLength(FEATS.length);
    expect(order[0]).toBe('gold1');
    expect(order.at(-1)).toBe('first');
    // 190 of 200 mosquitoes are nearer to the goal than 6 of 60 close calls.
    expect(order.indexOf('bugs1')).toBe(1);
    expect(order.indexOf('bugs1')).toBeLessThan(order.indexOf('near'));
  });
});

describe('the album', () => {
  it('tells for every missing animal where to look, without giving its name away', () => {
    for (const creature of ALBUM) {
      const text = hint(creature);
      expect(text, creature.id).not.toMatch(/[{}]|undefined|NaN/);
      expect(text.toLowerCase(), creature.id).not.toContain(creature.name.cs.toLowerCase());
      const { what, goal } = creature.goal;
      if (what.startsWith('secret:')) expect(text).toContain(LEVELS[what.slice(7) as LevelId].name.cs);
      else if (goal > 1) expect(text).toContain(String(goal));
    }
  });
});
