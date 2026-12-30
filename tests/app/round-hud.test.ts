import { describe, expect, it } from 'vitest';

import type { Foe, FoeState } from '../../src/round/foes';
import type { Round } from '../../src/round/round';
import { nextKey, typedOn } from '../../src/ui/board';
import { watched } from '../../src/ui/round-gauges';
import { atEdge } from '../../src/ui/round-hud';

describe('the number pad', () => {
  const type = (keys: string, digits: number): string => [...keys].reduce((value, key) => typedOn(value, key, digits), '');

  it('takes a million in world 2 and stays with five digits in world 1', () => {
    expect(type('1000000', 7)).toBe('1000000');
    expect(type('10000009', 7)).toBe('1000000');
    expect(type('123456', 5)).toBe('12345');
  });

  it('drops zeros in front, but a single one is a number', () => {
    expect(type('007', 7)).toBe('7');
    expect(type('0', 7)).toBe('0');
    expect(typedOn('70', 'erase', 7)).toBe('7');
    expect(typedOn('', 'erase', 7)).toBe('');
  });

  it('shows the way to the number after the solution, whatever has been typed so far', () => {
    expect(['', '7', '71', '714'].map((value) => nextKey(value, '714'))).toEqual(['7', '1', '4', 'ok']);
    expect(['8888888', '72', '7140', '4'].map((value) => nextKey(value, '714'))).toEqual(['erase', 'erase', 'erase', 'erase']);
    expect(['', '0'].map((value) => nextKey(value, '0'))).toEqual(['0', 'ok']);
  });
});

describe('the eye of the hunters', () => {
  const look = (...foes: [state: FoeState, away: number, sure: number][]): ReturnType<typeof watched> =>
    watched({ body: { s: 100 }, current: { foes: foes.map(([state, away, sure]) => ({ state, s: 100 + away, sure }) as Foe) } } as unknown as Round);

  it('is not there when nobody is near, asleep or dizzy', () => {
    expect(look()).toEqual({ near: false, sure: 0 });
    expect(look(['walk', 60, 0.9], ['sleep', 5, 0], ['dizzy', 5, 0.8], ['fetch', 5, 1])).toEqual({ near: false, sure: 0 });
  });

  it('opens as far as the most attentive one is sure, and wholly only when he runs', () => {
    expect(look(['walk', 20, 0], ['notice', 12, 0.6])).toEqual({ near: true, sure: 0.6 });
    expect(look(['notice', 12, 1]).sure).toBeLessThan(1);
    expect(look(['walk', 20, 0], ['chase', 12, 0]).sure).toBe(1);
  });
});

describe('the arrow of the jay', () => {
  it('stays inside of the picture and points at what lies outside', () => {
    for (const [x, y, front] of [[1.8, 0.5, true], [-3, 0.9, true], [0.5, -2, true], [0.4, 0.3, false], [0.9, 0.7, false]] as const) {
      const spot = { x, y, front };
      const turn = atEdge(spot, 16 / 9);
      expect(spot.x).toBeGreaterThan(0.05);
      expect(spot.x).toBeLessThan(0.95);
      expect(spot.y).toBeGreaterThan(0.3);
      expect(spot.y).toBeLessThan(0.8);
      if (front && Math.abs(x - 0.5) > 1) expect(Math.sign(Math.cos(turn))).toBe(Math.sign(x - 0.5));
      // What is behind her is shown below.
      if (!front) expect(Math.sin(turn)).toBeGreaterThan(0);
    }
  });
});
