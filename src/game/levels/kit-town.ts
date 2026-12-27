import type { Spawn } from '../types';
import { type Place, trail } from './kit';

/** Building blocks of the town chapter: chimneys that puff, bells, signs over the street. */

const times = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));
const alternate = (first: 1 | -1, i: number): number => first * (i % 2 ? -1 : 1);

/**
 * Chimneys that puff: around them, or over them while they hold their breath. The smoke rises where
 * the chimney ends.
 */
export function puffs(at: number, xs: readonly number[], gap: number, o: { top?: number; radius?: number; period?: number; on?: number; phase?: number; wave?: number } = {}): Spawn[] {
  const { top = -1.6, radius = 1.5, period = 3.4, on = 1.6, phase = 0, wave = 0.31 } = o;
  return xs.flatMap((x, i): Spawn[] => [
    { kind: 'post', at: at + i * gap, x, radius, top, look: 'chimney' },
    { kind: 'jet', at: at + i * gap, x, radius, look: 'smoke', period, on, phase: (phase + i * wave) % 1 },
  ]);
}

/** Bells that swing from side to side: below them, or past them on the side they have just left. */
export function bells(at: number, count: number, gap: number, o: { radius?: number; x?: number | readonly number[]; bottom?: number; swing?: number; period?: number; wave?: number; look?: string } = {}): Spawn[] {
  const { radius = 1.9, x = 0, bottom = -0.6, swing = 3.4, period = 4, wave = 0.5, look = 'bell' } = o;
  return times(count, (i): Spawn => ({
    kind: 'post',
    at: at + i * gap,
    x: typeof x === 'object' ? (x[i % x.length] as number) : x,
    radius,
    bottom,
    look,
    move: { x: swing, period, phase: (i * wave) % 1 },
  }));
}

/** Signs on iron arms that reach into the street, from the left and from the right in turn. */
export function signs(at: number, count: number, gap: number, o: { reach?: number; y?: number | readonly number[]; radius?: number; first?: 1 | -1; dust?: boolean; look?: string } = {}): Spawn[] {
  const { reach = 0.6, y = 0.6, radius = 1.3, first = 1, look = 'sign' } = o;
  const height = (i: number): number => (typeof y === 'object' ? (y[i % y.length] as number) : y);
  return [
    ...times(count, (i): Spawn => {
      const side = alternate(first, i);
      return { kind: 'beam', at: at + i * gap, y: height(i), radius, look, ...(side > 0 ? { left: -reach } : { right: reach }) };
    }),
    ...(o.dust === false ? [] : trail(times(count, (i): Place => [at + i * gap, -alternate(first, i) * 4.4, height(i) - 0.4]))),
  ];
}
