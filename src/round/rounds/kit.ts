import type { ChallengeSpec } from '../../game/types';
import type { Mechanic } from '../../learn/types';
import { AHEAD } from '../counter';
import type { BlockSpec, FolkId, Spot, Stretch, Thing } from '../types';

/**
 * Building blocks for the scripts of the rounds. `at` is always the distance from the start of the stretch, heights are counted from the
 * ground at its start. The nuts are the way: the child follows them, and so does the bot. Nuts, letters and stamps have to stand in the
 * script in the order in which one comes to them.
 *
 * What she can do: run 11.5 units per second; jump 3.3 high and 9 far (comfortable: 2.5 and 6); reach an edge 1.2 above that;
 * glide three units for every unit of height; climb 7.6 units per second.
 */

const times = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));

/** How far she goes on during a task: through a door, or from parcel to parcel (six rows at most). */
const GOES: Readonly<Record<Mechanic, number>> = { pick: 0, gates: 12.6, tunnel: 12.1, chain: 30, hunt: 0, lock: 0 };
/** She stands so far from the start of a stop. */
const STAND = 15;

/** A part of the way full of action. */
export function part(zone: string, length: number, shape: Omit<Stretch, 'zone' | 'length' | 'things'>, ...things: readonly (Thing | readonly Thing[])[]): Stretch {
  return { zone, length, ...shape, things: things.flat() as Thing[] };
}

/** Somebody waits for a letter: level ground, wide enough for all answers, and no danger. */
export function stop(zone: string, who: FolkId, asked: ChallengeSpec | readonly ChallengeSpec[], more: Partial<Stretch> = {}): Stretch {
  const tasks = Array.isArray(asked) ? (asked as readonly ChallengeSpec[]) : [asked as ChallengeSpec];
  const goes = tasks.reduce((sum, task) => sum + GOES[task.mechanic], 0);
  const last = Math.max(...tasks.map((task) => AHEAD[task.mechanic]));
  const length = Math.ceil(STAND + goes + last + 13);
  return { zone, length, width: 12, ...more, stop: { who, tasks, at: STAND }, things: [trail([3, 0, 0], [STAND - 3, 0, 0]), trail([length - 9, 0, 0], [length - 2, 0, 0]), ...(more.things ?? [])] };
}

/** The heights of these things are counted from the ground right below them. */
export const low = (...things: readonly (Thing | readonly Thing[])[]): Thing[] => (things.flat() as Thing[]).map((thing) => ({ ...thing, low: true }));

/** Nuts along the way. */
export const trail = (...places: readonly Spot[]): Thing => ({ kind: 'nuts', places });
/** Nuts that lead to something beside the way. They begin and end near the way itself. */
export const side = (...places: readonly Spot[]): Thing => ({ kind: 'nuts', places, side: true });

export const letter = (at: number, x: number, y: number, stuck = false): Thing => ({ kind: 'letter', at, x, y, ...(stuck ? { stuck } : {}) });
export const stamp = (at: number, x: number, y: number, stuck = false): Thing => ({ kind: 'stamp', at, x, y, ...(stuck ? { stuck } : {}) });
export const cones = (at: number, x: number, y = 0): Thing => ({ kind: 'cones', at, x, y });
export const hollow = (at: number, x: number, y: number, secret = 0): Thing => ({ kind: 'hollow', at, x, y, secret });
export const cover = (at: number, x: number, look: string, long = 4, wide = 4, y = 0): Thing => ({ kind: 'cover', at, long, x, wide, y, look });

/** Something to stand on. `mid` is its middle along the way. */
export const block = (mid: number, x: number, top: number, long: number, wide: number, look: string, more: Partial<BlockSpec> = {}): Thing => ({ kind: 'block', at: mid - long / 2, long, x, wide, top, look, ...more });
/** A platform that one can jump onto from below. */
export const deck = (mid: number, x: number, top: number, long: number, wide: number, look: string, more: Partial<BlockSpec> = {}): Thing => block(mid, x, top, long, wide, look, { thin: true, tall: 0.6, ...more });
export const trunk = (at: number, x: number, radius: number, top: number, look: string, bottom?: number): Thing => ({ kind: 'trunk', at, x, radius, top, look, ...(bottom === undefined ? {} : { bottom }) });
export const rope = (from: Spot, to: Spot, look: string, sag = 0.8): Thing => ({ kind: 'rope', from, to, sag, look });

/** Nuts up along the near side of a trunk, and onto what is at its top or beside it. */
export const climb = (at: number, x: number, radius: number, from: number, to: number): Thing => trail([at - radius - 0.6, x, from + 0.4], [at - radius - 0.6, x, to - 0.8]);

/** Something that throws her up, with nuts to its highest point. `high`: how far up. */
export function bouncer(at: number, x: number, top: number, high: number, look: string, size = 3): Thing[] {
  return [block(at, x, top, size, size, look, { bounce: Math.sqrt(72 * high), tall: Math.max(0.6, Math.min(top + 0.4, 2)) }), trail([at, x, top + 0.4], [at + 0.8, x, top + high * 0.75])];
}

/**
 * Nuts along the arc on which something throws her `high` up: from its upper side `from` to the landing `to`, which is not one of them. Too far
 * for a runner is a mistake in the script.
 */
export function toss(from: Spot, to: Spot, high: number): Thing {
  const up = Math.sqrt(high / 18);
  const time = up + Math.sqrt(Math.max(0, from[2] + high - to[2]) / 27);
  const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (from[2] + high < to[2] + 0.4 || far > 11.8 * time) throw new Error(`Toss from ${from.join('|')} to ${to.join('|')}: ${far.toFixed(1)} units in ${time.toFixed(2)} s`);
  const n = Math.max(4, Math.round(time / 0.2));
  return trail(...times(n, (i): Spot => {
    const t = (time * i) / n;
    return [from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n, from[2] + (t < up ? Math.sqrt(72 * high) * t - 18 * t * t : high - 27 * (t - up) ** 2)];
  }));
}

/** Stepping stones across a gap: places with a top. Nuts lie on each of them, and in an arc over what is between. */
export function stones(places: readonly Spot[], size: number, look: string, more: Partial<BlockSpec> = {}): Thing[] {
  return [...places.map(([at, x, y]) => block(at, x, y, size, size, look, { tall: 3, ...more })), trail(...arcs(places))];
}

/** Places joined by jumps: between two of them one more, a little higher. */
export function arcs(places: readonly Spot[], high = 1.5): Spot[] {
  return places.flatMap((from, i): Spot[] => {
    const to = places[i + 1];
    return to ? [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, Math.max(from[2], to[2]) + high]] : [from];
  });
}

/** Steps that lead up (or down): `count` platforms, each so much farther, higher and more to the side than the one before. */
export function steps(at: number, count: number, o: { far: number; high: number; x?: number; swing?: number; first?: number; long?: number; wide?: number; look: string; more?: Partial<BlockSpec> }): Thing[] {
  const { far, high, x = 0, swing = 0, first = high, long = 3.2, wide = 3.2, look, more } = o;
  const places = times(count, (i): Spot => [at + i * far, x + (i % 2 ? -swing : swing), first + i * high]);
  return [...places.map(([mid, side_, top]) => block(mid, side_, top, long, wide, look, { tall: 1.2, ...more })), trail(...arcs(places, 1.2))];
}

/** A jump at the edge lifts her this much before she glides. */
const LEAP = 2.4;
/**
 * Nuts along a glide: a jump at the edge `from`, then down to the landing `to`, with a bend of `bow` to the right. `take` = share of the way at
 * which a letter hangs. Too far or too steep a glide is a mistake in the script.
 */
export function glide(from: Spot, to: Spot, bow = 0, take?: number): Thing[] {
  const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const ratio = far / (from[2] + LEAP - to[2]);
  if (ratio > 2.95 || ratio < 2.25) throw new Error(`Glide from ${from.join('|')} to ${to.join('|')}: ${ratio.toFixed(2)} units for every unit of height; 2.3 to 2.9 is right`);
  const start = 5 / far;
  const at = (k: number): Spot => [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k + bow * Math.sin(Math.PI * k), from[2] + LEAP + (to[2] - from[2] - LEAP) * Math.max(0, (k - start) / (1 - start))];
  const places = (a: number, b: number): Spot[] => [0, 0.25, 0.5, 0.75, 1].map((k) => at(a + (b - a) * k));
  if (take === undefined) return [trail(from, ...places(start, 1))];
  return [trail(from, ...places(start, take)), letter(...at(take)), trail(...places(take, 1))];
}

/** A hunter who walks between two places. */
export const foe = (who: Extract<Thing, { kind: 'foe' }>['who'], ...beat: readonly (readonly [at: number, x: number])[]): Thing => ({ kind: 'foe', who, beat });
