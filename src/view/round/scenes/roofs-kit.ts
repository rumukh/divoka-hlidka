import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import type { Random } from '../../../core/rng';
import type { Mesher, Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import type { Bench } from '../../scenes/town-kit';

/** What all roofs are made of: ridge tiles, pantiles, bricks, walls with lit windows. */

/** Fired clay; each house has a range of its own. */
export const CLAYS: readonly (readonly Tone[])[] = [
  tones('#bc6240', '#b45a3a', '#c46a46', '#964c38', '#d28a60', '#a86850'),
  tones('#a05a46', '#985240', '#aa644e', '#7c4642', '#bc7c60', '#8a5850'),
  tones('#b87046', '#b0683f', '#c27c50', '#94583e', '#d09a68', '#a66c50'),
];
export const BRICKS = tones('#c86840', '#b45434', '#a44a30', '#d4804e', '#94442f', '#bc5e3c');
export const SANDSTONE = tones('#c8b49c', '#b8a48e', '#d6c4ac', '#a8947e');
export const PATINA = tones('#4f8a78', '#63a08c', '#3f7466', '#7ab8a0');
const MORTAR = new THREE.Color('#7a5a4e');
const MOSS = tones('#66803a', '#7c9444', '#56702f');
const CREAM = new THREE.Color('#efdfc2');
const PANES = tones('#ffb44a', '#ffc668', '#ffa238', '#ffd488');
const NIGHT = tones('#16244c', '#1c2c5a', '#121c3e');

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const add = (p: Point, a: Point, k: number): Point => [p[0] + a[0] * k, p[1] + a[1] * k, p[2] + a[2] * k];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Point): Point => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

interface Knot {
  p: Point;
  n: Point;
  u: number;
  v: number;
  light: number;
  tone: Tone;
}

/** A net of rows and columns. Its front is where row × column points to, or the other side with `back`. */
function net(m: Mesher, rows: number, cols: number, at: (i: number, k: number) => Knot, back: boolean): void {
  const first = m.size;
  for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) {
    const { p, n, u, v, light, tone } = at(i, k);
    m.vertex(p[0], p[1], p[2], n[0], n[1], n[2], u, v, tone, light);
  }
  for (let i = 0; i < rows - 1; i++) for (let k = 0; k < cols - 1; k++) {
    const q = first + i * cols + k;
    if (back) {
      m.triangle(q, q + 1, q + cols);
      m.triangle(q + 1, q + cols + 1, q + cols);
    } else {
      m.triangle(q, q + cols, q + 1);
      m.triangle(q + 1, q + cols, q + cols + 1);
    }
  }
}

/** Across a pantile: a round roll, and the hollow beside it. */
const ROLL = 0.46;
const PLACES = [0, 0.11, 0.23, 0.35, ROLL, 0.72, 1] as const;
const wave = (t: number): number => (t < ROLL ? 0.17 * Math.sin((Math.PI * t) / ROLL) : -0.05 * Math.sin((Math.PI * (t - ROLL)) / (1 - ROLL)));
const steep = (t: number): number => (t < ROLL ? ((0.17 * Math.PI) / ROLL) * Math.cos((Math.PI * t) / ROLL) : ((-0.05 * Math.PI) / (1 - ROLL)) * Math.cos((Math.PI * (t - ROLL)) / (1 - ROLL)));

export interface TileOptions {
  /** A corner at the upper edge, the way along the edge, and down the slope. */
  from: Point;
  along: Point;
  down: Point;
  long: number;
  deep: number;
  clay: readonly Tone[];
  random: Random;
  /** How much moss there is, 0 to 1. */
  moss?: number;
}

const mixed = new THREE.Color();

/** A slope full of pantiles, row by row; each a little crooked. */
export function pantiles(m: Mesher, { from, along, down, long, deep, clay, random, moss = 0.5 }: TileOptions): void {
  const inner = cross(along, down);
  const under = inner[1] < 0;
  const up = unit(under ? [-inner[0], -inner[1], -inner[2]] : inner);
  const cols = Math.max(1, Math.round(long / 1.04));
  const rows = Math.max(1, Math.round(deep / 1.02));
  const [w, d] = [long / cols, deep / rows];
  const seed = random.range(0, 40);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    // Mostly the same red; here and there a tile has been replaced.
    const tone = random.next() < 0.78 ? (clay[(r + c * 2) % 3] as Tone) : random.pick(clay);
    const [shift, lift, shade] = [random.range(-0.03, 0.03), random.range(-0.01, 0.02), random.range(0.93, 1.07)];
    const green = clamp((fbm(c * 0.21 + seed, r * 0.4, seed, 3) + moss - 0.42) * 2.6, 0, 1);
    const knot = (i: number, k: number): Knot => {
      const t = PLACES[k] as number;
      const h = wave(t) * (i === 0 ? 0.8 : 1);
      const lip = i === 2;
      const v = (r + (i === 0 ? 0 : 1)) * d + (i === 0 ? 0 : shift + 0.08);
      const high = h + (i === 0 ? 0 : 0.12 + lift) - (lip ? 0.13 : 0);
      const p = add(add(add(from, along, (c + t) * w), down, v), up, high);
      const n = lip ? down : unit(add(up, along, -steep(t) / w));
      const hollow = t > ROLL && t < 1 ? 1 : 0.35;
      const at = green * hollow * (i === 0 ? 0.5 : 1);
      return { p, n, u: (c + t) * w, v: -v, light: shade * (lip ? 0.5 : i === 0 ? 0.6 : 1.08) * (0.82 + clamp(h, -0.05, 0.17) * 1.7), tone: at > 0.05 ? mixed.copy(tone).lerp(MOSS[(r + c) % 3] as Tone, at * 0.85) : tone };
    };
    net(m, 2, PLACES.length, knot, !under);
    net(m, 2, PLACES.length, (i, k) => knot(i + 1, k), !under);
  }
}

/** Round tiles on a ridge, each over the end of the next one. `from`: middle of the top where they begin. */
export function ridgeTiles(m: Mesher, from: Point, along: Point, long: number, wide: number, high: number, clay: readonly Tone[], random: Random): void {
  const side: Point = unit(cross(along, [0, 1, 0]));
  const count = Math.max(1, Math.round(long / 1.55));
  const each = long / count;
  const cols = 9;
  const spread = 1.28;
  for (let i = 0; i < count; i++) {
    const tone = random.pick(clay);
    const shade = random.range(0.9, 1.14);
    const [turn, lift] = [random.range(-0.03, 0.03), random.range(-0.02, 0.03)];
    const green = random.next() < 0.45 ? random.range(0.3, 0.9) : 0;
    const start = i * each;
    // [place along the tile, how far it stands off, light]
    const rows = [[0, -0.12, 0.55], [0, 0.06, 1.2], [0.24, 0.07, 1.12], [0.29, 0, 0.8], [each * 0.7, -0.02, 1], [each + 0.12, -0.06, 0.72]] as const;
    const knot = (row: number, k: number): Knot => {
      const [t, off, light] = rows[row] as (typeof rows)[number];
      const a = ((k / (cols - 1)) * 2 - 1) * spread;
      const [x, y] = [(Math.sin(a) / Math.sin(spread)) * (wide / 2 + off), -(high * (1 - Math.cos(a))) / (1 - Math.cos(spread)) + off + lift];
      const p = add(add(add(from, along, start + t), side, x + turn * t), [0, 1, 0], y);
      const n = row === 0 ? ([-along[0], -along[1], -along[2]] as const) : unit([side[0] * Math.sin(a), Math.cos(a) * 1.1, side[2] * Math.sin(a)]);
      const low = Math.abs(a) / spread;
      const at = green * (row > 2 ? 0.9 : 0.35) * clamp(low * 1.5 - 0.35, 0, 1);
      return { p, n, u: x, v: -(start + t), light: light * shade * (1.05 - 0.22 * low), tone: at > 0.04 ? mixed.copy(tone).lerp(MOSS[i % 3] as Tone, at) : tone };
    };
    net(m, 2, cols, knot, true);
    net(m, rows.length - 1, cols, (row, k) => knot(row + 1, k), true);
  }
}

/** A level place on a wall: `u` to the right and `v` up as seen from outside, `w` away from it. */
export class Wall {
  readonly right: Point;

  constructor(
    readonly origin: Point,
    readonly out: Point,
  ) {
    this.right = [out[2], 0, -out[0]];
  }

  at(u: number, v: number, w = 0): Point {
    const { origin: o, right: r, out } = this;
    return [o[0] + r[0] * u + out[0] * w, o[1] + v, o[2] + r[2] * u + out[2] * w];
  }

  /** A flat piece with corners [u, v], counter-clockwise. */
  face(m: Mesher, corners: readonly (readonly [number, number])[], tone: Tone | ((v: number) => Tone), light: (v: number) => number = () => 1, w = 0): void {
    const first = m.size;
    for (const [u, v] of corners) {
      const p = this.at(u, v, w);
      m.vertex(p[0], p[1], p[2], this.out[0], this.out[1], this.out[2], u, v, typeof tone === 'function' ? tone(v) : tone, light(v));
    }
    for (let i = 1; i < corners.length - 1; i++) m.triangle(first, first + i, first + i + 1);
  }

  /** A wall from the street at the height `low` up to `high`: the lamps down there light its foot. */
  rise(m: Mesher, u0: number, u1: number, low: number, high: number, tone: Tone): void {
    const steps = [low, low + 1.5, low + 3.6, low + 6.6, high].filter((v, i, all) => i === 4 || (v < high - 0.5 && v < (all[4] as number)));
    for (let i = 0; i < steps.length - 1; i++) {
      const [a, b] = [steps[i] as number, steps[i + 1] as number];
      this.face(m, [[u0, a], [u1, a], [u1, b], [u0, b]], (v) => byLamps(tone, v - low), (v) => 0.72 + 0.28 * ((v - low) / (high - low)));
    }
  }

  /** A box on the wall: a frame, a sill, a shutter. `w`: where its back is, `thick`: how far it stands off. */
  slab(m: Mesher, u0: number, u1: number, v0: number, v1: number, thick: number, tone: Tone, w = 0): void {
    const q = (u: number, v: number, o: number): Point => this.at(u, v, w + o);
    m.quad([q(u0, v0, thick), q(u1, v0, thick), q(u1, v1, thick), q(u0, v1, thick)], tone, [0.9, 0.9, 1.04, 1.04]);
    m.quad([q(u0, v0, 0), q(u0, v0, thick), q(u0, v1, thick), q(u0, v1, 0)], tone, 0.8);
    m.quad([q(u1, v0, thick), q(u1, v0, 0), q(u1, v1, 0), q(u1, v1, thick)], tone, 0.7);
    m.quad([q(u0, v1, thick), q(u1, v1, thick), q(u1, v1, 0), q(u0, v1, 0)], tone, 1.12);
    m.quad([q(u0, v0, 0), q(u1, v0, 0), q(u1, v0, thick), q(u0, v0, thick)], tone, 0.55);
  }

  /** A window with its frame, bars and sill; `shutters`: their colour. */
  window(bench: Bench, u: number, v: number, wide: number, high: number, o: { lit: boolean; seed: number; shutters?: Tone; round?: boolean }): void {
    const m = bench('plaster');
    const half = wide / 2;
    this.slab(m, u - half - 0.2, u + half + 0.2, v - 0.12, v + high + 0.2, 0.1, CREAM);
    const n = Math.abs(o.seed);
    const tone = o.lit ? (PANES[n % 4] as Tone) : (NIGHT[n % 3] as Tone);
    const pane = o.lit ? bench('window') : m;
    if (o.round) {
      const r = half;
      const arch = Array.from({ length: 9 }, (_, i): [number, number] => [u + Math.cos((i / 8) * Math.PI) * r, v + high - r + Math.sin((i / 8) * Math.PI) * r]);
      this.face(pane, [[u - half, v], [u + half, v], ...arch], tone, (y) => (o.lit ? 1.12 - 0.36 * ((y - v) / high) : 1), 0.12);
    } else this.face(pane, [[u - half, v], [u + half, v], [u + half, v + high], [u - half, v + high]], tone, (y) => (o.lit ? 1.12 - 0.36 * ((y - v) / high) : 1), 0.12);
    this.slab(m, u - 0.05, u + 0.05, v, v + high, 0.06, CREAM, 0.12);
    this.slab(m, u - half, u + half, v + high * 0.58, v + high * 0.58 + 0.1, 0.06, CREAM, 0.12);
    this.slab(m, u - half - 0.34, u + half + 0.34, v - 0.3, v - 0.1, 0.34, CREAM);
    if (o.shutters) for (const s of [-1, 1]) {
      const a = u + s * (half + 0.22);
      const b = a + s * half * 0.94;
      this.slab(m, Math.min(a, b), Math.max(a, b), v - 0.06, v + high + 0.06, 0.12, o.shutters);
      for (let y = v + 0.2; y < v + high - 0.1; y += 0.34) this.face(m, [[Math.min(a, b) + 0.12, y], [Math.max(a, b) - 0.12, y], [Math.max(a, b) - 0.12, y + 0.14], [Math.min(a, b) + 0.12, y + 0.14]], o.shutters, () => 0.55, 0.125);
    }
  }
}

const STREET = new THREE.Color('#ff9440');
const shone = new THREE.Color();
/** The colour of a wall `y` above the street, in the light of the lamps. */
export function byLamps(tone: Tone, y: number): Tone {
  const k = 1.5 * Math.exp(-Math.max(0, y) / 4.4);
  return shone.setRGB(tone.r * (1 + k * STREET.r), tone.g * (1 + k * STREET.g), tone.b * (1 + k * STREET.b));
}

/** One brick or stone with bevelled edges, looking out of a wall. */
function brick(m: Mesher, wall: Wall, u0: number, u1: number, v0: number, v1: number, tone: Tone, light: number, thick = 0.09): void {
  const e = 0.06;
  const p = (u: number, v: number, w: number): Point => wall.at(u, v, w);
  m.quad([p(u0 + e, v0 + e, thick), p(u1 - e, v0 + e, thick), p(u1 - e, v1 - e, thick), p(u0 + e, v1 - e, thick)], tone, light, [u0 * 0.4, v0 * 0.4]);
  m.quad([p(u0, v1, 0), p(u0 + e, v1 - e, thick), p(u1 - e, v1 - e, thick), p(u1, v1, 0)], tone, light * 1.2);
  m.quad([p(u0, v0, 0), p(u1, v0, 0), p(u1 - e, v0 + e, thick), p(u0 + e, v0 + e, thick)], tone, light * 0.6);
  m.quad([p(u0, v0, 0), p(u0 + e, v0 + e, thick), p(u0 + e, v1 - e, thick), p(u0, v1, 0)], tone, light * 0.95);
  m.quad([p(u1 - e, v0 + e, thick), p(u1, v0, 0), p(u1, v1, 0), p(u1 - e, v1 - e, thick)], tone, light * 0.75);
}

/** The four walls of a pier made of single bricks, from the height `top` down. Returns the height at which they end. */
export function bricks(m: Mesher, halfX: number, halfZ: number, top: number, courses: number, random: Random, o: { tones?: readonly Tone[]; high?: number; long?: number } = {}): number {
  const { tones: all = BRICKS, high = 0.52, long = 1.15 } = o;
  const low = top - courses * high;
  for (const [out, half, off] of [[[0, 0, 1], halfX, halfZ], [[0, 0, -1], halfX, halfZ], [[1, 0, 0], halfZ, halfX], [[-1, 0, 0], halfZ, halfX]] as const) {
    const wall = new Wall([out[0] * off, 0, out[2] * off], out);
    wall.face(m, [[-half, low], [half, low], [half, top], [-half, top]], MORTAR, () => 0.75);
    for (let i = 0; i < courses; i++) {
      const [v0, v1] = [top - (i + 1) * high + 0.03, top - i * high - 0.03];
      let u = -half;
      let first = i % 2 === 1;
      while (u < half - 0.02) {
        let next = u + (first ? long * 0.5 : long) * random.range(0.9, 1.1);
        first = false;
        if (half - next < 0.35) next = half;
        brick(m, wall, u + 0.03, next - 0.03, v0, v1, random.pick(all), random.range(0.84, 1.16), random.range(0.06, 0.12));
        u = next;
      }
    }
  }
  return low;
}

/** A slab with bevelled edges and a level top: caps of chimneys, cornices, steps. `y` is its upper side. */
export function capstone(m: Mesher, x: number, y: number, z: number, halfX: number, halfZ: number, thick: number, tone: Tone, bevel = 0.12): void {
  const [a, b] = [halfX, halfZ];
  const e = Math.min(bevel, thick / 3);
  const p = (px: number, py: number, pz: number): Point => [x + px, y + py, z + pz];
  m.quad([p(-a + e, 0, b - e), p(a - e, 0, b - e), p(a - e, 0, -b + e), p(-a + e, 0, -b + e)], tone, 1.05);
  m.quad([p(-a + e, -thick, -b + e), p(a - e, -thick, -b + e), p(a - e, -thick, b - e), p(-a + e, -thick, b - e)], tone, 0.5);
  for (const [out, half, off] of [[[0, 0, 1], a, b], [[0, 0, -1], a, b], [[1, 0, 0], b, a], [[-1, 0, 0], b, a]] as const) {
    const wall = new Wall([x + out[0] * off, y, z + out[2] * off], out);
    wall.face(m, [[-half, -thick + e], [half, -thick + e], [half, -e], [-half, -e]], tone, (v) => 0.95 + 0.1 * (v / thick));
    const q = (u: number, v: number, w: number): Point => wall.at(u, v, w);
    m.quad([q(-half, -e, 0), q(half, -e, 0), q(half - e, 0, -e), q(-half + e, 0, -e)], tone, 1.24);
    m.quad([q(-half + e, -thick, -e), q(half - e, -thick, -e), q(half, -thick + e, 0), q(-half, -thick + e, 0)], tone, 0.62);
  }
}

/** Four plain walls from `top` down to the street at `bottom`. */
export function shaft(m: Mesher, halfX: number, halfZ: number, top: number, bottom: number, tone: Tone, x = 0, z = 0): void {
  for (const [out, half, off] of [[[0, 0, 1], halfX, halfZ], [[0, 0, -1], halfX, halfZ], [[1, 0, 0], halfZ, halfX], [[-1, 0, 0], halfZ, halfX]] as const) {
    new Wall([x + out[0] * off, 0, z + out[2] * off], out).rise(m, -half, half, bottom, top, tone);
  }
}
