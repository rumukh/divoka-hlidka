import { fbm, smooth } from '../../../core/noise';
import type { Land } from '../../../round/land';
import type { RoundDef } from '../../../round/types';

/** The shape of the beavers' gorge: how far away and how high its walls are, and where the brook runs when it is not on the way. */

/** A piece of running water: real way positions, how far it reaches to the left and to the right, and the height of its surface. */
export interface Reach {
  from: number;
  to: number;
  left: number;
  right: number;
  level(s: number): number;
  /** Units per second along the way, negative = towards the one who comes. */
  speed: number;
  /** 0 = calm, 1 = white water. */
  rough: number;
}

type Wall = readonly [zone: string, at: number, left: number, right: number, high: number];

/** From place to place: distance of the left and of the right wall from the edge of the way, and their height above the way. */
const WALLS: readonly Wall[] = [
  ['rim', 0, 34, 34, 5],
  ['rim', 46, 20, 24, 4],
  ['rim', 60, 9, 13, 28],
  ['rim', 150, 7, 9, 27],
  ['ford', 15, 13, 12, 26],
  ['logs', 40, 8, 9, 28],
  ['logs', 150, 6, 12, 27],
  ['clinic', 15, 11, 14, 25],
  ['mills', 30, 7, 8, 27],
  ['mills', 90, 7, 8, 22],
  ['mills', 190, 9, 14, 21],
  ['garden', 20, 16, 14, 20],
  ['pool', 60, 13, 15, 19],
  ['pool', 180, 12, 12, 22],
  ['weather', 25, 16, 13, 24],
  ['falls', 30, 4, 4, 34],
  ['falls', 66, 3, 3, 27],
  ['falls', 100, 7, 7, 17],
  ['hut', 15, 13, 13, 15],
  ['slide', 20, 5, 5, 16],
  ['slide', 140, 3.5, 3.5, 24],
  ['ravine', 2, 7, 7, 22],
  ['ravine', 22, 12, 12, 26],
  ['ravine', 56, 8, 8, 22],
  ['desk', 15, 13, 12, 21],
  ['works', 40, 13, 13, 24],
  ['works', 190, 9, 12, 24],
  ['works', 250, 12, 11, 17],
  ['school', 15, 14, 14, 17],
  ['dam', 6, 14, 14, 24],
  ['dam', 60, 14, 14, 33],
  ['dam', 98, 12, 12, 16],
  ['dam', 128, 7, 7, 10],
  ['lake', 20, 46, 50, 9],
  ['lake', 90, 46, 50, 9],
  ['lake', 140, 5, 5, 12],
  ['flood', 20, 4, 4, 22],
  ['flood', 200, 4, 5, 27],
  ['flood', 320, 5, 5, 25],
  ['leap', 4, 9, 9, 24],
  ['leap', 14, 50, 54, 12],
  ['leap', 60, 40, 40, 10],
  ['lodge', 20, 17, 17, 11],
  ['end', 50, 14, 14, 11],
];

/** The brook beside the way: on which side (-1 left), how far beyond the edge it begins and ends, and how far below the way it is. */
type Beside = readonly [zone: string, from: number, to: number, side: -1 | 1, near: number, far: number, below: number, rough: number];

const BESIDE: readonly Beside[] = [
  ['rim', 62, 137, 1, 1.2, 9, 1.2, 0.5],
  ['rim', 160, 212, 1, 1.4, 9, 1.2, 0.5],
  ['logs', 56, 74, 1, 1, 7, 1.1, 0.7],
  ['logs', 128, 193, 1, 1.4, 9, 1.4, 0.6],
  ['logs', 206, 307, 1, 1.6, 9.5, 1.4, 0.5],
  ['mills', 15, 41, 1, 1.2, 7.4, 1.3, 0.8],
  ['mills', 44, 63, 1, 1.2, 7.4, 1.5, 0.6],
  ['mills', 100, 236, 1, 1.4, 9.5, 1.5, 0.5],
  ['garden', 0, 86, 1, 2, 12, 1.4, 0.35],
  ['pool', 111, 303, 1, 1.4, 10, 1.3, 0.4],
  ['falls', 0, 27, 1, 1.4, 9, 1.3, 0.5],
  ['falls', 112, 142, 1, 1.4, 8, 1.4, 0.6],
  ['hut', 0, 37, -1, 1.6, 11, 1.4, 0.4],
  ['ravine', 6, 38, 1, -40, 40, 1, 0.6],
  ['desk', 0, 37, 1, 1.6, 10, 1.4, 0.4],
  ['works', 0, 161, 1, 1.4, 11, 1.4, 0.6],
  ['works', 171, 198, 1, 1.4, 11, 1.4, 0.6],
  ['works', 217, 284, 1, 1.6, 10.6, 1.5, 0.5],
  ['school', 0, 37, 1, 1.8, 11, 1.4, 0.4],
  ['lodge', 0, 109, 1, 9, 80, 1.2, 0.1],
];

const ease = (t: number): number => t * t * (3 - 2 * t);

export class Course {
  readonly reaches: Reach[] = [];
  private readonly places: { s: number; left: number; right: number; high: number }[];
  /** For every slice of the way: the water that is there. */
  private readonly slices = new Map<number, Reach[]>();

  constructor(
    private readonly land: Land,
    private readonly def: RoundDef,
  ) {
    this.places = WALLS.map(([zone, at, left, right, high]) => ({ s: this.start(zone) + at, left, right, high })).sort((a, b) => a.s - b.s);
    for (const hole of land.holes) {
      if (hole.look !== 'water') continue;
      const zone = def.stretches[land.stretch(hole.from + 1)]?.zone;
      if (zone === 'lake' || zone === 'leap') continue;
      this.add({ from: hole.from, to: hole.to, left: hole.left, right: hole.right, level: () => hole.y, speed: zone === 'pool' ? -1.2 : -5, rough: zone === 'pool' ? 0.08 : 0.55 });
    }
    for (const [zone, from, to, side, near, far, below, rough] of BESIDE) {
      const start = this.start(zone);
      const middle = land.width(start + (from + to) / 2);
      const [a, b] = [side * (middle + near), side * (middle + far)];
      this.add({ from: start + from, to: start + to, left: Math.min(a, b), right: Math.max(a, b), level: (s) => land.country(s) - below, speed: -2 - rough * 6, rough });
    }
  }

  private start(zone: string): number {
    const i = this.def.stretches.findIndex((stretch) => stretch.zone === zone);
    if (i < 0) throw new Error(`No zone ${zone}`);
    return this.land.path.starts[i] as number;
  }

  private add(reach: Reach): void {
    this.reaches.push(reach);
    for (let k = Math.floor((reach.from - 4) / 20); k <= Math.floor((reach.to + 4) / 20); k++) this.slices.set(k, [...(this.slices.get(k) ?? []), reach]);
  }

  /** Walls at a place: distance on that side, and height. */
  wall(s: number, side: -1 | 1): { near: number; high: number } {
    const { places } = this;
    let i = places.findIndex((place) => place.s > s);
    if (i < 0) i = places.length;
    const a = places[Math.max(0, i - 1)] as (typeof places)[number];
    const b = places[Math.min(places.length - 1, i)] as (typeof places)[number];
    const k = b.s > a.s ? ease(Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s)))) : 0;
    const [near, next] = side < 0 ? [a.left, b.left] : [a.right, b.right];
    return { near: near + (next - near) * k, high: a.high + (b.high - a.high) * k };
  }

  /** Is there water within `radius` of a place? */
  wet(s: number, x: number, radius: number): boolean {
    for (const reach of this.slices.get(Math.floor(s / 20)) ?? []) if (s > reach.from - radius && s < reach.to + radius && x > reach.left - radius && x < reach.right + radius) return true;
    return this.land.holes.some((hole) => s > hole.from - radius && s < hole.to + radius && x > hole.left - radius && x < hole.right + radius);
  }

  /** Height of the country above the way, `out` units beyond its edge. */
  hills(s: number, out: number, side: -1 | 1): number {
    const { near, high } = this.wall(s, side);
    // The foot of the wall winds, and its ledges are of different height.
    const bend = fbm(s * 0.026, side * 7, 2, 3) * Math.min(4.5, near * 0.45);
    const o = out - near - bend;
    const ledge = 0.45 + 0.2 * fbm(s * 0.05, 5, side * 3, 2);
    const steep = high * (ledge * smooth(0, 4.4, o) + (1 - ledge) * smooth(7.5, 12.5, o));
    const bank = 0.45 * smooth(0, 3, out) * smooth(near + 2, near - 1, out) + 0.5 * fbm(s * 0.14, out * 0.2, side, 2) * smooth(0.5, 3, out);
    const top = (fbm(s * 0.012, side * 9, out * 0.014, 3) * 7 + 2.5) * smooth(14, 50, o) + smooth(50, 170, o) * 14;
    let y = steep + bank + top;
    const x = side * (this.land.width(s) + out);
    for (const reach of this.slices.get(Math.floor(s / 20)) ?? []) {
      if (s < reach.from - 1 || s > reach.to + 1) continue;
      const deep = Math.min((x - reach.left) * 0.8, (reach.right - x) * 0.8, 1.6);
      if (deep <= -1.6) continue;
      const bed = reach.level(s) - this.land.country(s) - 0.2 - deep;
      y = Math.min(y, bed + 1.6 * smooth(0.4, -1.4, deep));
    }
    return y;
  }
}
