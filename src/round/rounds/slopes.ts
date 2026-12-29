import type { BlockSpec, Spot, Thing } from '../types';
import { block, trail } from './kit';

/** Building blocks for slopes: whatever lies on the ground of a stretch and follows it, and ramps. */

export type Heights = readonly (readonly [at: number, y: number])[];

/** Height of the ground at a place of the stretch, joined by the same soft lines as in the engine. */
export function groundOf(land: Heights): (at: number) => number {
  const points = [[0, 0] as const, ...land.filter(([at]) => at > 0)];
  return (at) => {
    let k = 0;
    while (k < points.length - 2 && at > (points[k + 1] as readonly [number, number])[0]) k++;
    const [a, y0] = points[k] as readonly [number, number];
    const [b, y1] = points[k + 1] ?? [a + 1, y0];
    const t = Math.min(1, Math.max(0, (at - a) / Math.max(0.01, b - a)));
    return y0 + (y1 - y0) * t * t * (3 - 2 * t);
  };
}

/** A place between two others, on a soft line. */
const between = (places: readonly (readonly [at: number, x: number])[], at: number): number => {
  let k = 0;
  while (k < places.length - 2 && at > (places[k + 1] as readonly [number, number])[0]) k++;
  const [a, x0] = places[k] as readonly [number, number];
  const [b, x1] = places[k + 1] as readonly [number, number];
  const t = Math.min(1, Math.max(0, (at - a) / (b - a)));
  return x0 + (x1 - x0) * t * t * (3 - 2 * t);
};

/**
 * A slide of ice that follows the ground and winds through `places`: whoever steps on it is carried along with the speed `pull`. The pieces
 * are only what she stands on; the scenery draws one smooth band through all of them. Nuts lie along its middle.
 */
export function slide(land: Heights, places: readonly (readonly [at: number, x: number])[], o: { wide?: number; pull?: number; slick?: number; look?: string; nuts?: boolean } = {}): Thing[] {
  const { wide = 7, pull = 6, slick = 0.9, look = 'slide', nuts = true } = o;
  const ground = groundOf(land);
  const [from] = places[0] as readonly [number, number];
  const [to] = places[places.length - 1] as readonly [number, number];
  const count = Math.round((to - from) / 4);
  const long = (to - from) / count;
  const pieces = Array.from({ length: count }, (_, i): Thing => {
    const a = from + i * long;
    const [y0, y1] = [ground(a), ground(a + long)];
    const [x0, x1] = [between(places, a), between(places, a + long)];
    return block(a + long / 2, (x0 + x1) / 2, (y0 + y1) / 2 + 0.07, long, wide, look, { tall: 0.5, thin: true, slick, lean: { s: (y1 - y0) / long }, belt: { s: pull, x: (pull * (x1 - x0)) / long } });
  });
  if (!nuts) return pieces;
  const line = Array.from({ length: Math.round((to - from) / 5) }, (_, i): Spot => [from + 2 + i * 5, between(places, from + 2 + i * 5), ground(from + 2 + i * 5) + 0.1]);
  return [...pieces, trail(...line)];
}

/** A ramp that throws her up at its end: a slope of `long` units, `tall` at its end, and from there `high` up. `y`: height of the ground below it. */
export function ramp(at: number, x: number, y: number, o: { high: number; long?: number; tall?: number; wide?: number; look?: string; more?: Partial<BlockSpec> }): Thing[] {
  const { high, long = 6, tall = 1.5, wide = 6, look = 'ramp', more = {} } = o;
  return [
    block(at - 0.6 - long / 2, x, y + tall / 2, long, wide, look, { tall: tall + 0.8, thin: true, lean: { s: tall / long }, ...more }),
    block(at, x, y + tall, 1.2, wide, `${look}-edge`, { tall: tall + 0.8, thin: true, bounce: Math.sqrt(72 * high) }),
  ];
}
