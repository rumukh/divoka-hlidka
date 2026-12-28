import { describe, expect, it, vi } from 'vitest';
import { burst, Soundtrack } from '../../src/app/soundtrack';
import type { Speaker } from '../../src/app/speaker';
import type { Sound } from '../../src/audio/sound';
import { FixedTasks } from '../../src/dev/fixed-tasks';
import { Flight, STEP } from '../../src/game/flight';
import { LEVELS } from '../../src/game/levels';
import { OBSTACLES, placeAt } from '../../src/game/obstacles';
import { NO_INPUT, type LevelDef, type Spawn } from '../../src/game/types';

vi.mock('../../src/view/assets', () => ({ url: (path: string) => path }));

/** A straight flight with these things on its way. */
function fly(spawn: Spawn[]): { flight: Flight; heard: { id: string; now: number }[]; step(): void } {
  const level: LevelDef = {
    id: 'blot', chapter: 'library', name: { cs: '', en: '' }, motto: { cs: '', en: '' }, music: 'den', ambience: 'amb_den', skills: [], par: 1, swift: 1,
    sections: [{ zone: 'stamps', length: 600, width: 11, height: 6, spawn }],
  };
  const flight = new Flight(level, new FixedTasks(), 'a');
  const heard: { id: string; now: number }[] = [];
  const sound = { play: (id: string) => heard.push({ id, now: flight.now }), playMusic: () => undefined, loop: () => undefined } as unknown as Sound;
  const soundtrack = new Soundtrack(sound, { say: () => undefined, chat: () => undefined } as unknown as Speaker, flight, level);
  return {
    flight,
    heard,
    step: () => {
      flight.step(NO_INPUT);
      for (const event of flight.events.splice(0)) soundtrack.event(event);
      soundtrack.update();
    },
  };
}

describe('things that strike in a rhythm', () => {
  const press = (x: number): Spawn => ({ kind: 'post', at: 150, x, radius: 2, bottom: 1.4, look: 'press', move: { y: 7.4, period: 3.2, phase: 0.1 } });

  it('are heard when they are down, once for those that strike together', () => {
    const { flight, heard, step } = fly([press(-7), press(0), press(7)]);
    const thing = flight.ways[0]?.entities.find((e) => e.look === 'press');
    while (flight.s < 140) step();
    const blows = heard.filter(({ id }) => id === 'stamp');
    expect(blows.length).toBeGreaterThan(0);
    for (const { now } of blows) expect(placeAt(thing as never, now, { x: 0, y: 0 }).y).toBeLessThan(-7.39);
    blows.slice(1).forEach(({ now }, i) => expect(now - (blows[i]?.now ?? 0)).toBeCloseTo(3.2, 1));
  });

  it('are quiet far ahead and once they are behind', () => {
    const { flight, heard, step } = fly([press(0)]);
    while (flight.s < 55) step();
    expect(heard.some(({ id }) => id === 'stamp')).toBe(false);
    while (flight.s < 160) step();
    const count = heard.filter(({ id }) => id === 'stamp').length;
    for (let i = 0; i < 6 / STEP; i++) step();
    expect(heard.filter(({ id }) => id === 'stamp')).toHaveLength(count);
  });
});

describe('things that burst', () => {
  it('sound like what they are made of: nobody hears stones in the library', () => {
    for (const id of ['books', 'ink', 'paper', 'blot'] as const) {
      const { sections, secrets = [] } = LEVELS[id];
      const spawn = [...sections, ...secrets.flatMap((secret) => secret.sections)].flatMap((section) => section.spawn ?? []);
      // Walls burst when somebody bumps into them, some things under a strong dash, and everything but a jet before a comet.
      const looks = new Set(spawn.flatMap((thing) => ('look' in thing && thing.look && thing.kind !== 'jet' && OBSTACLES.has(thing.kind as never) ? [thing.look] : [])));
      expect(looks.size, id).toBeGreaterThan(10);
      for (const look of looks) expect(burst(look), `${id}: ${look}`).not.toBe('smash_rock');
    }
    expect(burst('facade')).toBe('smash_rock');
  });
});

describe('things that fall', () => {
  it('land with the sound of what they are', () => {
    const landing = (look: string): string[] => {
      const { flight, heard, step } = fly([{ kind: 'fall', at: 120, x: 6, radius: 1.6, top: 12, look }]);
      while (flight.s < 180) step();
      return heard.map(({ id }) => id).filter((id) => /drop|land|crystal/.test(id));
    };
    expect(landing('tome')).toEqual(['drop_down', 'land_book']);
    expect(landing('stalactite')).toEqual(['crystal_fall', 'crystal_break']);
  });
});
