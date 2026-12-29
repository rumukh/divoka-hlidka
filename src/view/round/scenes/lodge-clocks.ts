import * as THREE from 'three';

import type { Mesher, Point, Tone } from '../../mesher';
import { roman } from '../../scenes/clock-kit';
import { group, type PieceMaker } from '../pieces';
import { alive, type Bench, box, BRASS, CREAM, DARK, each, IRON, made, nth, OAK, RED, TAU } from './lodge-kit';

/** Clocks of the lodge: they tell the time of the player's own clock, and their pendulums swing. */

/** What the scenery has to move: hands and pendulums. */
export interface Ticking {
  hour?: THREE.Object3D;
  minute?: THREE.Object3D;
  pendulum?: THREE.Object3D;
  /** Seconds for one swing there and back. */
  period?: number;
}

/** The face of a clock with Roman numerals, looking to +Z, and its two hands. */
export function face(bench: Bench, x: number, y: number, z: number, r: number): { hour: THREE.Object3D; minute: THREE.Object3D } {
  const gold = bench('gold');
  bench('cap|matt').lathe([x, y, z], [0, 0, 1], [[0, r], [0.05, r * 0.98], [0.06, 0.001]], 36, CREAM[1] as Tone);
  gold.lathe([x, y, z], [0, 0, 1], [[0, r * 1.14], [0.16, r * 1.12], [0.2, r * 1.02], [0.08, r * 0.98]], 36, BRASS[1] as Tone);
  const ink = bench('skin');
  for (const i of each(12)) {
    const a = Math.PI / 2 - ((i + 1) / 12) * TAU;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const size = r * 0.21;
    // The numerals stand on the middle.
    roman(ink, i + 1, (u, v): Point => [x + cos * r * 0.78 + (-sin * -u + cos * v) * size * 0.5, y + sin * r * 0.78 + (cos * -u + sin * v) * size * 0.5, z + 0.09], IRON[2] as Tone, 0.3, 0.05);
  }
  const hand = (long: number, wide: number, lift: number): THREE.Group => {
    const g = made((own) => {
      const m = own('metal');
      m.beam([0, -long * 0.16, 0], [0, long * 0.72, 0], wide, 0.05, IRON[2] as Tone, 0.02);
      m.crystal([0, long * 0.66, 0], [0, 1, 0], long * 0.34, wide * 1.3, 4, IRON[2] as Tone, IRON[2] as Tone);
      own('gold').ball(0, 0, 0.03, wide * 1.1, BRASS[1] as Tone, 9, 6);
    });
    g.position.set(x, y, z + lift);
    return g;
  };
  return { hour: hand(r * 0.62, r * 0.1, 0.14), minute: hand(r * 0.9, r * 0.075, 0.2) };
}

/** A pendulum that hangs from its origin. */
export function pendulum(long: number, r: number): THREE.Group {
  return made((bench) => {
    const gold = bench('gold');
    bench('wood').beam([0, 0, 0], [0, -long + r, 0], r * 0.22, r * 0.12, OAK[2] as Tone, 0.03);
    gold.lathe([0, -long, 0.12 * r], [0, 0, 1], [[-0.24 * r, 0.001], [-0.2 * r, r * 0.8], [-0.08 * r, r], [0.06 * r, r * 0.96], [0.14 * r, r * 0.7], [0.2 * r, r * 0.5], [0.16 * r, r * 0.3], [0.24 * r, 0.001]], 28, (_t, i) => nth(BRASS, i % 2 ? 1 : 0));
  });
}

/** The case of a grandfather clock: `h` high, looking to +Z, its foot at the origin. Returns what moves. */
export function grandfather(bench: Bench, add: (o: THREE.Object3D) => void, wide: number, deep: number, h: number, tones: readonly Tone[] = DARK): Ticking {
  const wood = bench('wood');
  const gold = bench('gold');
  const w = wide / 2;
  const t = (i: number): Tone => nth(tones, i);
  box(wood, 0, 0, h * 0.06, 0, wide, deep, t(0), 0.12, 1);
  box(wood, 0, h * 0.06, h * 0.24, -0.1, wide * 0.92, deep * 0.9, t(1), 0.12, 2);
  box(wood, 0, h * 0.09, h * 0.21, deep * 0.38, wide * 0.6, deep * 0.12, t(3), 0.16, 3);
  box(wood, 0, h * 0.24, h * 0.28, 0, wide, deep, t(0), 0.16, 4);
  // The body is a box with a door of glass; behind it the pendulum.
  for (const s of [-1, 1]) box(wood, s * wide * 0.36, h * 0.28, h * 0.66, -0.12, wide * 0.14, deep * 0.82, t(1), 0.1, s + 6);
  box(wood, 0, h * 0.28, h * 0.32, -0.12, wide * 0.7, deep * 0.82, t(1), 0.08, 8);
  box(wood, 0, h * 0.62, h * 0.66, -0.12, wide * 0.7, deep * 0.82, t(1), 0.08, 9);
  box(wood, 0, h * 0.3, h * 0.64, -deep * 0.38, wide * 0.7, deep * 0.1, t(2), 0.05, 10);
  for (const s of [-1, 1]) {
    gold.lathe([s * wide * 0.44, h * 0.28, deep * 0.3], [0, 1, 0], [[0, 0.2], [0.3, 0.16], [h * 0.36, 0.14], [h * 0.38, 0.2]], 9, t(3));
    gold.lathe([s * wide * 0.16, h * 0.4, -0.1], [0, 1, 0], [[0, 0.001], [0.02, 0.2], [1.1, 0.2], [1.12, 0.05], [h * 0.22, 0.03]], 10, BRASS[0] as Tone);
  }
  box(wood, 0, h * 0.66, h * 0.7, 0, wide * 1.02, deep, t(0), 0.16, 11);
  // The head with the dial, and a broken gable with a golden pine cone.
  box(wood, 0, h * 0.7, h * 0.92, -0.05, wide * 0.94, deep * 0.92, t(1), 0.12, 12);
  for (const s of [-1, 1]) {
    gold.lathe([s * wide * 0.44, h * 0.7, deep * 0.42], [0, 1, 0], [[0, 0.22], [0.2, 0.13], [h * 0.19, 0.12], [h * 0.21, 0.22]], 10, BRASS[0] as Tone);
    wood.tube(each(8).map((i): Point => [s * (w * (1 - i / 9)), h * 0.93 + 0.7 * Math.sin((i / 7) * 1.9), deep * 0.36]), 0.24, 7, t(3));
  }
  box(wood, 0, h * 0.92, h * 0.955, 0, wide * 1.04, deep, t(0), 0.14, 13);
  const { hour, minute } = face(bench, 0, h * 0.81, deep * 0.42, wide * 0.36);
  const swing = pendulum(h * 0.27, wide * 0.13);
  swing.position.set(0, h * 0.62, 0.1);
  add(hour);
  add(minute);
  add(swing);
  return { hour, minute, pendulum: swing, period: 2.4 };
}

/** The grandfather clock on whose top a stamp lies. It stands at the right wall and looks into the hall. */
export const longcase: PieceMaker = (solid) => {
  const h = solid.top - solid.bottom;
  let ticking: Ticking = {};
  const body = made((bench, add) => {
    ticking = grandfather(bench, add, solid.halfS * 2, solid.halfX * 2, h);
    // Level on top.
    box(bench('wood'), 0, h * 0.955, h, 0, solid.halfS * 2 - 0.2, solid.halfX * 2 - 0.2, DARK[2] as Tone, 0.12, 5);
  });
  body.position.y = -h;
  body.rotation.y = -Math.PI / 2;
  return beating(group(body), ticking);
};

/** Its hands and its pendulum move. */
const beating = <T extends THREE.Object3D>(root: T, ticking: Ticking): T => alive(root, [ticking.hour, ticking.minute, ticking.pendulum].filter((each1) => each1 !== undefined), (now) => tell(ticking, now, new Date()));

/** A cuckoo clock like a small house, on a wall; its roof ridge is at the origin. */
export function cuckooClock(bench: Bench, x: number, y: number, z: number, size: number, kind = 0): void {
  const wood = bench('wood');
  const at = (a: number, b: number, c = 0): Point => [x + a * size, y + b * size, z + c * size];
  box(wood, x, y - 2.2 * size, y - 0.6 * size, z + 0.5 * size, 1.7 * size, 1 * size, nth(DARK, kind), 0.08 * size);
  for (const s of [-1, 1]) wood.beam(at(s * 1.35, -1, 0.55), at(0, 0.12, 0.55), 0.22 * size, 1.4 * size, nth(DARK, kind + 1), 0.05 * size);
  const gold = bench('gold');
  bench('cap|matt').lathe(at(0, -1.5, 1), [0, 0, 1], [[0, 0.52 * size], [0.05 * size, 0.5 * size], [0.06 * size, 0.001]], 18, CREAM[1] as Tone);
  gold.lathe(at(0, -1.5, 1), [0, 0, 1], [[0, 0.6 * size], [0.1 * size, 0.56 * size], [0.06 * size, 0.5 * size]], 18, BRASS[1] as Tone);
  for (const [a, long] of [[0.6 + kind, 0.3], [2.2 + kind * 2, 0.42]] as const) wood.beam(at(0, -1.5, 1.09), at(Math.cos(a) * long, -1.5 + Math.sin(a) * long, 1.09), 0.06 * size, 0.03 * size, IRON[2] as Tone, 0.01);
  // The little door, and weights like pine cones.
  box(wood, x, y - 0.86 * size, y - 0.4 * size, z + 1.02 * size, 0.42 * size, 0.08 * size, RED[1] as Tone, 0.03);
  for (const s of [-1, 1]) {
    const long = 1.4 + 0.5 * ((kind + s) % 2 === 0 ? 1 : 0.2);
    gold.tube([at(s * 0.35, -2.2, 0.5), at(s * 0.35, -2.2 - long, 0.5)], 0.03 * size, 4, BRASS[2] as Tone);
    wood.lathe(at(s * 0.35, -2.2 - long, 0.5), [0, -1, 0], [[0, 0.05 * size], [0.14 * size, 0.18 * size], [0.42 * size, 0.16 * size], [0.66 * size, 0.001]], 9, DARK[2] as Tone, (t, a) => 1 + 0.14 * Math.sin(a * 5 + t * 14));
  }
}

/** Hands show the time of the day. */
export function tell({ hour, minute, pendulum: swing, period = 2 }: Ticking, now: number, time: Date): void {
  const minutes = time.getMinutes() + time.getSeconds() / 60;
  if (minute) minute.rotation.z = (-minutes / 60) * TAU;
  if (hour) hour.rotation.z = (-((time.getHours() % 12) + minutes / 60) / 12) * TAU;
  if (swing) swing.rotation.z = 0.2 * Math.sin((now / period) * TAU);
}

/** A cogwheel in the plane of X and Y around its middle. */
export function cog(m: Mesher, x: number, y: number, z: number, r: number, thick: number, teeth: number, tones: readonly Tone[], spokes = 5): void {
  const half = thick / 2;
  const [rim, root] = [r * 0.8, r * 0.92];
  const count = teeth * 4;
  const outer = (i: number): number => (i % 4 < 2 ? r : root);
  const at = (a: number, q: number, dz: number): Point => [x + Math.cos(a) * q, y + Math.sin(a) * q, z + dz];
  for (const i of each(count)) {
    const [a, b] = [(i / count) * TAU, ((i + 1) / count) * TAU];
    const [ra, rb] = [outer(i), outer(i)];
    m.quad([at(a, rim, half), at(a, ra, half), at(b, rb, half), at(b, rim, half)], nth(tones, 1), 1.05);
    m.quad([at(b, rim, -half), at(b, rb, -half), at(a, ra, -half), at(a, rim, -half)], nth(tones, 0), 0.8);
    m.quad([at(a, ra, half), at(a, ra, -half), at(b, rb, -half), at(b, rb, half)], nth(tones, 0), 0.95);
    m.quad([at(b, rim, half), at(b, rim, -half), at(a, rim, -half), at(a, rim, half)], nth(tones, 2), 0.8);
    const next = outer(i + 1);
    if (next !== rb) m.quad([at(b, Math.min(rb, next), half), at(b, Math.max(rb, next), half), at(b, Math.max(rb, next), -half), at(b, Math.min(rb, next), -half)], nth(tones, 2), 0.9);
  }
  for (const i of each(spokes)) {
    const a = ((i + 0.5) / spokes) * TAU;
    m.beam(at(a, r * 0.1, 0), at(a, rim * 1.02, 0), r * 0.13, thick * 0.8, nth(tones, 0), 0.04);
  }
  m.lathe([x, y, z - half * 1.5], [0, 0, 1], [[0, 0.001], [0.01, r * 0.2], [thick * 1.5, r * 0.2], [thick * 1.5 + 0.02, r * 0.1], [thick * 1.9, r * 0.09], [thick * 1.9, 0.001]], 16, nth(tones, 3));
}
