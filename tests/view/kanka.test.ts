import { describe, expect, it } from 'vitest';

import { FixedTasks } from '../../src/dev/fixed-tasks';
import { Bot } from '../../src/game/bot';
import { Flight, STEP } from '../../src/game/flight';
import { LEVELS } from '../../src/game/levels';
import type { FoeId, LevelDef, Section } from '../../src/game/types';
import { solved } from '../../src/view/foes';
import { farewell } from '../../src/view/kanka';
import { modelsOf } from '../../src/view/scenes';

/** A fight of two tasks. */
const duel = (who: FoeId): LevelDef => {
  const part: Section = { zone: 'home', length: 300, foe: { who, attacks: [{ at: 200, kind: 'aim', count: 2 }] } };
  const ask = (final: boolean): Section => ({ zone: 'home', length: 180, foe: { who }, challenges: [{ mechanic: 'pick', skills: ['calc.addsub'], boss: true, final }] });
  return { ...LEVELS.cave, sections: [part, ask(false), part, ask(true), { zone: 'home', length: 300 }], secrets: [] };
};

describe('Captain Kaňka', () => {
  it('has a file of his own, and only his flight loads it', () => {
    const groups = (who: FoeId): string[] => modelsOf(duel(who)).filter((group) => group === 'kanka' || group === 'bosses');
    expect(groups('kanka')).toEqual(['kanka']);
    expect(groups('kudla')).toEqual(['bosses']);
    expect(groups('komarula')).toEqual([]);
  });

  it('is as slim as before when a broken-off fight goes on, although the engine counts anew', () => {
    const flight = new Flight(duel('kanka'), new FixedTasks(), 'duel');
    const bot = new Bot(flight, { think: 0.3 });
    expect(solved(flight)).toBe(0);
    while (flight.answers === 0 || flight.challenge) {
      flight.step(bot.next(STEP));
      flight.events.length = 0;
    }
    const later = new Flight(duel('kanka'), new FixedTasks(), 'duel', { from: flight.snapshot() });
    later.step(bot.next(STEP));
    expect(later.duel.foe?.hits).toBe(0);
    expect(solved(later)).toBe(1);
  });

  it('whizzes about when he is beaten, hangs upright in front of the hero while he speaks, and then leaves', () => {
    const struck = { ahead: 40, x: -20, y: 4 };
    const stay = 12;
    expect(farewell(0, stay, struck)).toMatchObject({ ...struck, size: 1, over: false });
    let before = farewell(0, stay, struck);
    for (let t = STEP; t < stay; t += STEP) {
      const now = farewell(t, stay, struck);
      expect(Math.hypot(now.ahead - before.ahead, now.x - before.x, now.y - before.y), `jumps after ${t.toFixed(2)} s`).toBeLessThan(2.5);
      expect(now.over).toBe(false);
      if (t > 2.1) {
        expect(now.ahead).toBeCloseTo(21, 0);
        expect(Math.abs(Math.sin(now.turn / 2)), 'head up').toBeLessThan(0.01);
      }
      before = now;
    }
    expect(farewell(stay + 1.2, stay, struck).over).toBe(true);
  });
});
