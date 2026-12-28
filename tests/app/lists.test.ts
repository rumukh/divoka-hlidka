import { describe, expect, it } from 'vitest';

import { ALBUM } from '../../src/game/album';
import { FEATS } from '../../src/game/feats';
import { LEVELS } from '../../src/game/levels';
import type { LevelId } from '../../src/game/types';
import { heard } from '../../src/game/library';
import { SKILLS } from '../../src/learn/types';
import { give, newPilot } from '../../src/save/save';
import { albumOf, hint } from '../../src/ui/album';
import { inOrder } from '../../src/ui/feats';
import { shelf } from '../../src/ui/wardrobe';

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

describe('with Czech switched off', () => {
  const pilot = newPilot('Blesk');
  pilot.settings.disabled = SKILLS.filter((id) => /^(spell|words|grammar|read)\./.test(id));

  it('nothing asks for what can only be found in the library, but nothing that was won is gone', () => {
    const wares = (): (string | undefined)[] => (['fur', 'wings', 'trail'] as const).flatMap((slot) => shelf(pilot, 'usak', slot)).filter((ware) => ware?.needs && 'what' in ware.needs && ware.needs.what === 'letters').map((ware) => ware?.id);
    expect(wares()).toEqual([]);
    expect(albumOf(pilot).length).toBeLessThan(albumOf(newPilot('Vlnka')).length);
    give(pilot, 'wings', 'ink');
    expect(wares()).toEqual(['ink']);
    // Whoever has found enough letters before can still buy.
    const found = newPilot('Fousek');
    found.settings.disabled = [...pilot.settings.disabled];
    for (const id of ['books', 'ink'] as const) found.levels[id] = { ...(found.levels[id] as object), plays: 1, best: 1, medal: 1, gems: 3, badges: [], secret: false, modes: [], air: 1 } as never;
    expect(shelf(found, 'usak', 'trail').map((ware) => ware?.id)).toContain('ink');
    expect(shelf(found, 'usak', 'fur').map((ware) => ware?.id)).not.toContain('blotted');
  });

  it('nobody talks about a page that does not come', () => {
    const { disabled } = pilot.settings;
    expect(['books.page', 'blot.whole', 'books.maps'].map((line) => heard(line, disabled))).toEqual([false, false, true]);
    // „Read it once more“ needs both: the page itself, and the question about the whole.
    expect(['books.page', 'books.whole'].map((line) => heard(line, ['read.whole']))).toEqual([true, false]);
    expect(['books.page', 'books.whole'].map((line) => heard(line, ['read.facts']))).toEqual([false, false]);
    expect(['books.page', 'books.whole'].map((line) => heard(line, ['spell.first']))).toEqual([true, true]);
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
