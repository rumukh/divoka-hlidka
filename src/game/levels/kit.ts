import type { Mechanic } from '../../learn/types';
import type { ChallengeSpec, Hole, Motion, Section, Spawn } from '../types';

/**
 * Building blocks for the scripts of the flights. `at` is always the distance from the start of the
 * section. Most blocks also lay stardust: it shows the safe way, to the player as well as to bats that
 * fly by themselves.
 */

export type Place = readonly [at: number, x: number, y: number];

const times = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));
const ease = (t: number): number => t * t * (3 - 2 * t);
const turned = (move: Motion | undefined, phase: number): { move: Motion } | Record<string, never> => (move ? { move: { ...move, phase: (move.phase ?? 0) + phase } } : {});

/** Length of the part of a level in which one task is solved. */
const ROOM: Record<Mechanic, number> = { pick: 172, gates: 176, tunnel: 172, hunt: 190, chain: 250, lock: 155 };

/** A part with a task (or several, one after another): straight, level and without obstacles. */
export function task(zone: string, challenge: ChallengeSpec | readonly ChallengeSpec[], more: Partial<Section> = {}): Section {
  const challenges = Array.isArray(challenge) ? (challenge as readonly ChallengeSpec[]) : [challenge as ChallengeSpec];
  return { zone, length: challenges.reduce((sum, c) => sum + ROOM[c.mechanic], 0), climb: 0, width: 11, height: 6, ...more, challenges };
}

/** A part full of action. */
export function action(zone: string, length: number, shape: Omit<Section, 'zone' | 'length' | 'spawn'>, ...spawn: readonly (Spawn | readonly Spawn[])[]): Section {
  return { zone, length, ...shape, spawn: spawn.flat() as Spawn[] };
}

/** Stardust along a soft line through several places. */
export function trail(places: readonly Place[], gap = 3.7): Spawn[] {
  const out: Spawn[] = [];
  places.forEach(([from, x, y], i) => {
    const next = places[i + 1];
    if (!next) {
      out.push({ kind: 'dust', pattern: 'line', at: from, count: 1, x, y });
      return;
    }
    const [to, toX, toY] = next;
    const count = Math.max(1, Math.round((to - from) / gap));
    for (let k = 0; k < count; k++) {
      const t = k / count;
      out.push({ kind: 'dust', pattern: 'line', at: from + (to - from) * t, count: 1, x: x + (toX - x) * ease(t), y: y + (toY - y) * ease(t) });
    }
  });
  return out;
}

/** Moon rings that carry the hero from one to the next. */
export const rings = (places: readonly Place[], move?: Motion): Spawn[] => [
  ...places.map(([at, x, y], i): Spawn => ({ kind: 'ring', at, x, y, ...turned(move, i * 0.25) })),
  ...(move ? [] : trail(places.flatMap(([at, x, y], i) => (i < places.length - 1 ? [[at + 5, x, y] as const, [(places[i + 1] as Place)[0] - 4, (places[i + 1] as Place)[1], (places[i + 1] as Place)[2]] as const] : [])))),
];

/** Posts left and right in turn: the way winds through between them. */
export function slalom(
  at: number,
  count: number,
  gap: number,
  o: { look: string; radius?: number; x?: number; lane?: number; y?: number; first?: 1 | -1; top?: number; bottom?: number; move?: Motion; dust?: boolean },
): Spawn[] {
  const { radius = 1.6, x = 2.6, lane = 3.6, y = 0, first = 1 } = o;
  const side = (i: number): number => first * (i % 2 ? -1 : 1);
  return [
    ...times(count, (i): Spawn => ({
      kind: 'post',
      at: at + i * gap,
      x: side(i) * x,
      radius,
      look: o.look,
      ...(o.top === undefined ? {} : { top: o.top }),
      ...(o.bottom === undefined ? {} : { bottom: o.bottom }),
      ...turned(o.move, i * 0.3),
    })),
    ...(o.dust === false ? [] : trail(times(count, (i): Place => [at + i * gap, -side(i) * lane, y]))),
  ];
}

/** Beams high and low in turn: under, over, under. `hold`: so far before and after each beam the stardust keeps its height. */
export function bars(at: number, count: number, gap: number, o: { look: string; radius?: number; y?: number; lane?: number; x?: number; first?: 1 | -1; move?: Motion; dust?: boolean; hold?: number }): Spawn[] {
  const { radius = 1.1, y = 1.5, lane = 2.6, x = 0, first = 1, hold = 0 } = o;
  const side = (i: number): number => first * (i % 2 ? -1 : 1);
  return [
    ...times(count, (i): Spawn => ({ kind: 'beam', at: at + i * gap, y: side(i) * y, radius, look: o.look, ...turned(o.move, i * 0.3) })),
    ...(o.dust === false ? [] : trail(times(count, (i) => i).flatMap((i) => (hold > 0 ? [-hold, hold] : [0]).map((d): Place => [at + i * gap + d, x, -side(i) * lane])))),
  ];
}

/** An opening for `walls`. */
export const hole = (x: number, y: number, w = 2.4, h = 2.2, round = false): Hole => ({ x, y, w, h, round });

/** Walls with openings, one after another; the stardust leads through the first opening of each. */
export function walls(at: number, gap: number, look: string, openings: readonly (Hole | readonly Hole[])[], more: { brittle?: boolean; move?: Motion; dust?: boolean } = {}): Spawn[] {
  const all = openings.map((o) => (Array.isArray(o) ? (o as readonly Hole[]) : [o as Hole]));
  return [
    ...all.map((holes, i): Spawn => ({ kind: 'wall', at: at + i * gap, look, holes, ...(more.brittle ? { brittle: true } : {}), ...turned(more.move, i * 0.3) })),
    ...(more.dust === false || more.move ? [] : trail(all.flatMap((holes, i): Place[] => {
      const { x, y } = holes[0] as Hole;
      return [[at + i * gap - 5, x, y], [at + i * gap + 5, x, y]];
    }))),
  ];
}

/** Teeth from the floor and the roof that snap together and open again. */
export function jaws(
  at: number,
  count: number,
  gap: number,
  o: { below: string; above: string; xs?: readonly number[]; radius?: number; y?: number; open?: number; bite?: number; period?: number; wave?: number },
): Spawn[] {
  const { xs = [-6, -2, 2, 6], radius = 2.2, y = 0, open = 3.4, bite = 2, period = 3, wave = 0.37 } = o;
  return times(count, (i) => i).flatMap((i) =>
    xs.flatMap((x): Spawn[] => [
      { kind: 'post', at: at + i * gap, x, radius, top: y - open, look: o.below, move: { y: bite, period, phase: i * wave } },
      { kind: 'post', at: at + i * gap, x, radius, bottom: y + open, look: o.above, move: { y: -bite, period, phase: i * wave } },
    ]),
  );
}

/** Geysers, steam or lightning that burst out one after another. */
export function jets(
  at: number,
  xs: readonly number[],
  gap: number,
  o: { look: string; radius?: number; from?: 'floor' | 'roof' | 'left' | 'right'; y?: number; reach?: number; period?: number; on?: number; phase?: number; wave?: number },
): Spawn[] {
  const { radius = 1.6, period = 3, on = 1.2, phase = 0, wave = 0.29 } = o;
  return xs.map((x, i): Spawn => ({
    kind: 'jet',
    at: at + i * gap,
    x,
    y: o.y ?? 0,
    radius,
    look: o.look,
    period,
    on,
    phase: (phase + i * wave) % 1,
    ...(o.from ? { from: o.from } : {}),
    ...(o.reach === undefined ? {} : { reach: o.reach }),
  }));
}

/** Things that come rushing towards the hero, each on its own line. */
export function rush(at: number, lines: readonly (readonly [x: number, y: number])[], gap: number, o: { look: string; radius?: number; speed?: number }): Spawn[] {
  return lines.map(([x, y], i): Spawn => ({ kind: 'ball', at: at + i * gap, x, y, radius: o.radius ?? 1.8, look: o.look, rush: o.speed ?? 14 }));
}

/** Things that cross the way from one side to the other. The best place is behind them, where they came from. */
export function crossing(
  at: number,
  count: number,
  gap: number,
  o: { look: string; radius?: number; y?: number | readonly number[]; first?: 1 | -1; same?: boolean; wide?: number; time?: number; high?: number; ahead?: number },
): Spawn[] {
  const { radius = 1.9, first = 1, wide = 15, time = 4, high = 0, ahead = 60 } = o;
  return times(count, (i): Spawn => {
    const side = o.same ? first : first * (i % 2 ? -1 : 1);
    const y = typeof o.y === 'object' ? (o.y[i % o.y.length] as number) : (o.y ?? 0);
    return { kind: 'ball', at: at + i * gap, x: side * wide, y, radius, look: o.look, cross: { x: -side * wide, y, time, high, ahead } };
  });
}

/** Things that fall, each in another place; the stardust goes around them. */
export function rain(at: number, xs: readonly number[], gap: number, o: { look: string; radius?: number; top?: number; lane?: number; dust?: boolean }): Spawn[] {
  const { radius = 1.4, top = 1.6, lane = 4 } = o;
  const free = (x: number): number => (x > 0 ? Math.min(-1.5, x - lane) : Math.max(1.5, x + lane));
  return [
    ...xs.map((x, i): Spawn => ({ kind: 'fall', at: at + i * gap, x, radius, top, look: o.look })),
    ...(o.dust === false ? [] : trail(xs.map((x, i): Place => [at + i * gap, free(x), 0]))),
  ];
}

/** Rings that hurt when touched: the way leads through their middles. */
export function hoops(places: readonly Place[], o: { look: string; radius?: number; thick?: number; move?: Motion; dust?: boolean }): Spawn[] {
  return [
    ...places.map(([at, x, y], i): Spawn => ({ kind: 'hoop', at, x, y, radius: o.radius ?? 3.6, thick: o.thick ?? 0.7, look: o.look, ...turned(o.move, i * 0.3) })),
    ...(o.dust === false || o.move ? [] : trail(places)),
  ];
}

/** A spiral of stardust around the line of flight. */
export const helix = (at: number, count: number, amp = 3.4, x = 0, y = 0, gap = 2.8): Spawn => ({ kind: 'dust', pattern: 'helix', at, count, amp, x, y, gap });

/** Mosquitoes in one of their formations. */
export const bugs = (pattern: 'line' | 'vee' | 'circle' | 'cloud' | 'wave' | 'snake', at: number, count: number, x = 0, y = 0, size = 2.8, more: { armored?: boolean; gun?: boolean; gold?: boolean } = {}): Spawn => ({
  kind: 'bugs',
  pattern,
  at,
  count,
  x,
  y,
  size,
  ...more,
});

export const gem = (at: number, x: number, y: number, hidden = false): Spawn => ({ kind: 'gem', at, x, y, ...(hidden ? { hidden } : {}) });

export const door = (at: number, x: number, y: number, needs?: 'dash' | 'turbo', secret = 0): Spawn => ({ kind: 'door', at, x, y, secret, ...(needs ? { needs } : {}) });

/** Things that float in the air and sway around their places, each a little later than the one before. */
export function adrift(at: number, places: readonly (readonly [x: number, y: number, radius?: number])[], gap: number, o: { look: string; radius?: number; move?: Motion; wave?: number }): Spawn[] {
  const { radius = 2.8, move, wave = 0.3 } = o;
  return places.map(([x, y, r], i): Spawn => ({ kind: 'ball', at: at + i * gap, x, y, radius: r ?? radius, look: o.look, ...turned(move, i * wave) }));
}

/** Two rows of things that swing towards each other and apart again: the way leads through between them. */
export function pinch(at: number, count: number, gap: number, o: { look: string; radius?: number; x?: number; y?: number | readonly number[]; close?: number; period?: number; wave?: number; dust?: boolean }): Spawn[] {
  const { radius = 2.8, x = 6, close = 1.6, period = 4, wave = 0.35 } = o;
  const height = (i: number): number => (typeof o.y === 'object' ? (o.y[i % o.y.length] as number) : (o.y ?? 0));
  return [
    ...times(count, (i) => i).flatMap((i) =>
      [-1, 1].map((side): Spawn => ({ kind: 'ball', at: at + i * gap, x: side * x, y: height(i), radius, look: o.look, move: { x: side * close, period, phase: i * wave } })),
    ),
    ...(o.dust === false ? [] : trail(times(count, (i): Place => [at + i * gap, 0, height(i)]))),
  ];
}

/** Things that sink past from above, for places without a ground on which something could land. The stardust goes around them. */
export function sinking(at: number, xs: readonly number[], gap: number, o: { look: string; radius?: number; time?: number; ahead?: number; lane?: number; dust?: boolean }): Spawn[] {
  const { radius = 1.5, time = 4.2, ahead = 60, lane = 4 } = o;
  const free = (x: number): number => (x > 0 ? Math.min(-1.5, x - lane) : Math.max(1.5, x + lane));
  return [
    ...xs.map((x, i): Spawn => ({ kind: 'ball', at: at + i * gap, x, y: 13, radius, look: o.look, cross: { x, y: -13, time, ahead } })),
    ...(o.dust === false ? [] : trail(xs.map((x, i): Place => [at + i * gap, free(x), 0]))),
  ];
}
