import * as THREE from 'three';

import type { Assets } from '../../assets';
import { type Mesher, type Point, type Tone, tones } from '../../mesher';
import { coal } from './station-iron';
import { type Bench, BRASS, CREAM, forged, IRON, NAVY, pane, pillow, PLANK, RED, ring, rod, spoked, WHITE, WINE } from './station-kit';

/** Coaches, wagons and engines. They look towards -Z; their rails lie at y = 0. */

export const SOOT = tones('#2b2e3c', '#373b4c', '#20222d');
const WARM = tones('#ffbe62', '#ffd891');
const WHEEL = tones('#b8322e', '#8f2622');
const STEEL = tones('#b9c4dc', '#8b98b6');
const ROOF_TONE = tones('#3c4a76', '#2d385c');
export const FOREST = tones('#2f6a55', '#245142', '#3f8069');

export interface Livery {
  /** Below the windows, frames, lines. */
  body: readonly Tone[];
  band: Tone;
  line: Tone;
  roof: readonly Tone[];
}
export const MAIL: Livery = { body: NAVY, band: NAVY[2] as Tone, line: BRASS[0] as Tone, roof: ROOF_TONE };
export const EXPRESS: Livery = { body: WINE, band: CREAM[0] as Tone, line: BRASS[0] as Tone, roof: tones('#5b5566', '#474252') };
export const LOCAL: Livery = { body: FOREST, band: CREAM[1] as Tone, line: BRASS[2] as Tone, roof: tones('#4f5a66', '#3e4752') };

type Section = readonly [x: number, y: number];

/** A skin over a cross-section, from the back (z0) to the front (z1). Seen along the way the corners go from the left over the top to the right. */
export function loft(m: Mesher, section: readonly Section[], z0: number, z1: number, tone: Tone | ((i: number) => Tone), light = 1): void {
  const n = section.length;
  const first = m.size;
  let run = 0;
  const color = typeof tone === 'function' ? tone : (): Tone => tone;
  section.forEach(([x, y], i) => {
    const [ax, ay] = section[Math.max(0, i - 1)] as Section;
    const [bx, by] = section[Math.min(n - 1, i + 1)] as Section;
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const [nx, ny] = [-(by - ay) / l, (bx - ax) / l];
    if (i > 0) run += Math.hypot(x - (section[i - 1] as Section)[0], y - (section[i - 1] as Section)[1]);
    for (const z of [z0, z1]) m.vertex(x, y, z, nx, ny, 0, run, z, color(i), light * (0.74 + 0.26 * Math.max(0, ny)));
  });
  for (let i = 0; i < n - 1; i++) {
    const q = first + i * 2;
    m.triangle(q, q + 2, q + 1);
    m.triangle(q + 2, q + 3, q + 1);
  }
}

/** A flat end with the outline of a cross-section. `side` 1 looks to the back (+Z). */
export function lid(m: Mesher, section: readonly Section[], z: number, side: 1 | -1, tone: Tone, light = 0.9): void {
  const first = m.size;
  for (const [x, y] of section) m.vertex(x, y, z, 0, 0, side, x, -y, tone, light);
  for (let i = 1; i < section.length - 1; i++) {
    if (side > 0) m.triangle(first, first + i + 1, first + i);
    else m.triangle(first, first + i, first + i + 1);
  }
}

/** A round body along the way: rows from the back to the front, each with its middle, half width and half height. Flat on top where `square` is more than 2. */
export function hull(m: Mesher, rows: readonly { z: number; y: number; w: number; h: number; tone?: Tone }[], square: number, tone: Tone, sides = 30): void {
  const first = m.size;
  for (const { z, y, w, h, tone: own } of rows) {
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const k = 1 / (Math.abs(c) ** square + Math.abs(s) ** square) ** (1 / square);
      const [nx, ny] = [(Math.sign(c) * Math.abs(c * k) ** (square - 1)) / Math.max(w, 0.01), (Math.sign(s) * Math.abs(s * k) ** (square - 1)) / Math.max(h, 0.01)];
      const l = Math.hypot(nx, ny) || 1;
      m.vertex(c * k * w, y + s * k * h, z, nx / l, ny / l, 0, a * w, z, own ?? tone, 0.74 + 0.26 * Math.max(0, ny / l));
    }
  }
  const step = sides + 1;
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < sides; i++) {
      const q = first + j * step + i;
      m.triangle(q, q + step, q + 1);
      m.triangle(q + 1, q + step, q + step + 1);
    }
  }
}

/** Two pairs of wheels in a frame. */
function bogie(b: Bench, z: number, r = 0.95, half = 2.1): void {
  for (const dz of [-1.45, 1.45]) {
    for (const x of [-half, half]) spoked(b, [x, r, z + dz], r, 0.34, WHEEL[1] as Tone, STEEL[1] as Tone, 6);
    rod(b.of('metal'), [-half, r, z + dz], [half, r, z + dz], 0.14, IRON[1] as Tone, 6);
  }
  for (const x of [-half - 0.42, half + 0.42]) {
    pillow(b.of('metal'), [x, r + 0.25, z], [0.26, 0.46, 4.4], 0.08, SOOT[1] as Tone, { fine: 1 });
    for (const dz of [-1.45, 1.45]) pillow(b.of('metal'), [x * 1.04, r, z + dz], [0.36, 0.62, 0.62], 0.1, SOOT[0] as Tone, { fine: 1 });
  }
}

/** The outline of a coach roof, for its half width and the height of its upper side. Nearly level, so that one can run on it. */
export const roofline = (half: number, top: number): Section[] => {
  const side: Section[] = [[half + 0.14, top - 1.5], [half + 0.16, top - 1.16], [half + 0.02, top - 0.76], [half - 0.32, top - 0.42], [half - 0.85, top - 0.2], [half - 1.7, top - 0.07], [half * 0.4, top - 0.01]];
  return [...side.map(([x, y]): Section => [-x, y]), [0, top], ...[...side].reverse()];
};

export interface CoachOptions {
  long: number;
  /** Half width and height of the upper side above the rails. */
  half?: number;
  top?: number;
  livery?: Livery;
  /** Windows for people, or the doors of a mail van. */
  kind?: 'mail' | 'people';
  /** The last wagon: red lamps and a wide ladder at its back. */
  last?: boolean;
  wheels?: boolean;
  /** Height at which its floor begins. */
  floor?: number;
}

/** A coach. Its middle is at z = 0. */
export function coach(b: Bench, o: CoachOptions): void {
  const { long, half = 4.3, top = 9.2, livery = MAIL, kind = 'mail', last = false, wheels = true, floor = 2.2 } = o;
  const h = long / 2;
  const { body, band, line, roof } = livery;
  const m = b.of('metal');
  const outline = roofline(half, top);
  loft(m, outline, h + 0.12, -h - 0.12, roof[0] as Tone, 1.05);
  // Bands over the roof, with a line of brass on both sides of them.
  const over = (z: number, wide: number, up: number, tone: Tone, stuff = 'metal'): void => loft(b.of(stuff), outline.map(([x, y], i): Section => (i === 0 || i === outline.length - 1 ? [x, y] : [x * (1 + up / half), y + up])), z + wide / 2, z - wide / 2, tone, 1.08);
  const bands = Math.max(1, Math.round(long / 4.6));
  for (let i = 0; i <= bands; i++) {
    const z = h - 0.35 - (i * (long - 0.7)) / bands;
    over(z, 0.62, 0.05, roof[1] as Tone);
    for (const e of [-0.36, 0.36]) over(z + e, 0.08, 0.062, line, 'gold');
  }
  // Hatches with frames of brass lie flat in the roof, air vents stand at its edges.
  for (let i = 0; i < bands; i++) {
    const z = h - 0.35 - ((i + 0.5) * (long - 0.7)) / bands;
    if (i % 2 === 1) {
      pillow(b.of('gold'), [0, top + 0.03, z], [2.1, 0.12, 1.3], 0.05, line, { fine: 1 });
      pillow(m, [0, top + 0.06, z], [1.66, 0.12, 0.9], 0.04, new THREE.Color('#5a4a3a'), { fine: 1 });
    }
    for (const side of [-1, 1]) {
      const at: Point = [side * (half - 0.75), top - 0.24, z];
      b.of('gold').lathe(at, [0, 1, 0], [[0, 0.2], [0.26, 0.18], [0.28, 0.32], [0.4, 0.33], [0.52, 0.2], [0.55, 0.01]], 12, BRASS[(i + 1) % 2] as Tone);
    }
  }
  // Sides.
  const [low, high] = [floor, top - 1.45];
  const sill = high - 3.1;
  const head = high - 0.55;
  for (const side of [-1, 1] as const) {
    const face = (z0: number, z1: number, y0: number, y1: number, tone: Tone, out: number, stuff = 'metal', light = 1): void => {
      const x = side * (half + out);
      b.of(stuff).quad(side > 0 ? [[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]] : [[x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1]], tone, [light * 0.86, light * 0.86, light, light]);
    };
    face(h, -h, low, high + 0.2, body[0] as Tone, 0);
    face(h, -h, sill - 0.25, high + 0.1, band, 0.02);
    for (const y of [low + 0.35, sill - 0.32, head + 0.32]) face(h - 0.2, -h + 0.2, y, y + 0.09, line, 0.035, 'gold');
    if (kind === 'people') {
      const count = Math.max(2, Math.round((long - 3) / 2.7));
      for (let i = 0; i < count; i++) {
        const z = h - 1.5 - ((i + 0.5) * (long - 3)) / count;
        window_(b, side, half, z, 0.86, sill, head, band === body[2] ? (CREAM[0] as Tone) : (body[1] as Tone), i);
      }
      for (const z of [h - 0.8, -h + 0.8]) {
        pillow(m, [side * (half + 0.02), (low + head) / 2, z], [0.12, head - low, 1.1], 0.05, body[1] as Tone, { fine: 1 });
        window_(b, side, half + 0.05, z, 0.36, sill, head, BRASS[0] as Tone, 9);
        rod(b.of('gold'), [side * (half + 0.2), low + 0.9, z - 0.72], [side * (half + 0.2), sill + 1.4, z - 0.72], 0.05, BRASS[1] as Tone, 5);
      }
    } else {
      // Sliding doors with the horn of the post, and small high windows.
      const doors = long > 22 ? [-long * 0.24, long * 0.24] : long > 9 ? [0] : [];
      for (const z of doors) {
        pillow(m, [side * (half + 0.05), (low + high) / 2, z], [0.2, high - low - 0.3, 3.7], 0.07, body[2] as Tone, { fine: 1 });
        for (const dz of [-1.75, 1.75]) face(z + dz + 0.05, z + dz - 0.05, low + 0.3, high - 0.2, line, 0.17, 'gold');
        horn(b, [side * (half + 0.18), (low + high) / 2 + 0.2, z], side, 0.95);
        rod(b.of('gold'), [side * (half + 0.3), high + 0.02, z + 3], [side * (half + 0.3), high + 0.02, z - 3], 0.07, BRASS[2] as Tone, 6);
      }
      for (let z = h - 1.6; z > -h + 1.2; z -= 2.6) if (doors.every((d) => Math.abs(d - z) > 2.7)) window_(b, side, half, z, 0.62, sill + 0.7, head, BRASS[0] as Tone, Math.round(z));
    }
  }
  // Ends: a door between bellows, buffers and lamps.
  for (const side of [1, -1] as const) {
    const z = side * h;
    lid(m, [[-half, low], [-half, high], ...outline.filter(([, y]) => y > high), [half, high], [half, low]], z, side, body[0] as Tone);
    const at = (x: number, y: number, out = 0): Point => [x, y, z + side * out];
    pillow(m, at(0, (low + high) / 2, 0.25), [3, high - low - 0.5, 0.6], 0.12, SOOT[2] as Tone, { fine: 1 });
    for (let y = low + 0.7; y < high - 0.4; y += 0.5) pillow(m, at(0, y, 0.55), [3.1, 0.18, 0.14], 0.05, SOOT[1] as Tone, { fine: 1 });
    pillow(m, at(0, (low + high) / 2 - 0.1, 0.62), [1.9, high - low - 1.2, 0.1], 0.05, body[2] as Tone, { fine: 1 });
    b.of('window').quad(side > 0 ? [[-0.6, sill + 0.4, z + 0.69], [0.6, sill + 0.4, z + 0.69], [0.6, head - 0.3, z + 0.69], [-0.6, head - 0.3, z + 0.69]] : [[0.6, sill + 0.4, z - 0.69], [-0.6, sill + 0.4, z - 0.69], [-0.6, head - 0.3, z - 0.69], [0.6, head - 0.3, z - 0.69]], WARM[0] as Tone);
    for (const x of [-2.4, 2.4]) {
      m.lathe(at(x, 1.75), [0, 0, side], [[0, 0.3], [0.7, 0.3], [0.72, 0.17], [1.25, 0.17], [1.26, 0.62], [1.36, 0.6], [1.4, 0.01]], 14, IRON[1] as Tone);
      if (last && side > 0) {
        m.lathe(at(x * 1.42, high - 0.5, 0.05), [0, 0, 1], [[0, 0.42], [0.5, 0.42], [0.52, 0.3]], 12, BRASS[2] as Tone);
        b.of('glow').lathe(at(x * 1.42, high - 0.5, 0.52), [0, 0, 1], [[0, 0.36], [0.16, 0.24], [0.2, 0.01]], 12, new THREE.Color('#ff3a28'));
      }
    }
    // Rungs from the plate between two wagons up to the roof, over the whole width.
    if (side > 0) {
      for (const x of [-half + 0.5, half - 0.5, -1.75, 1.75]) rod(m, at(x, low - 0.2, 0.42), at(x, top - 0.55, 0.42), 0.09, BRASS[2] as Tone, 6);
      for (let y = low + 0.2; y < top - 0.7; y += 0.66) for (const [x0, x1] of [[-half + 0.5, -1.75], [1.75, half - 0.5]] as const) rod(b.of('gold'), at(x0, y, 0.42), at(x1, y, 0.42), 0.085, BRASS[Math.round(y * 3) % 2] as Tone, 6);
    }
  }
  // Frame, boxes and wheels.
  pillow(m, [0, floor - 0.25, 0], [half * 1.96, 0.55, long - 0.1], 0.08, SOOT[0] as Tone, { fine: 1 });
  if (!wheels) return;
  const far = Math.max(1.8, h - 4.2);
  for (const z of long > 12 ? [far, -far] : [0]) bogie(b, z);
  if (long > 16) {
    for (const side of [-1, 1]) {
      m.tube([[side * 3.4, floor - 0.4, far - 2.4], [side * 3.4, 0.9, 3], [side * 3.4, 0.9, -3], [side * 3.4, floor - 0.4, -far + 2.4]], 0.12, 6, SOOT[1] as Tone);
      pillow(m, [side * 3.5, 1.15, 0], [0.9, 1.1, 3.4], 0.1, SOOT[1] as Tone, { fine: 1 });
    }
  }
}

/** A lit window in the side of a coach, with curtains or somebody's head behind it. */
function window_(b: Bench, side: 1 | -1, half: number, z: number, wide: number, y0: number, y1: number, frame: Tone, kind: number): void {
  const x = side * (half + 0.05);
  const quad = (za: number, zb: number, low: number, high: number, tone: Tone, out: number): void => {
    const px = x + side * out;
    b.of('window').quad(side > 0 ? [[px, low, za], [px, low, zb], [px, high, zb], [px, high, za]] : [[px, low, zb], [px, low, za], [px, high, za], [px, high, zb]], tone, [0.84, 0.84, 1, 1]);
  };
  quad(z + wide, z - wide, y0, y1, pane(WARM[Math.abs(kind) % 2] as Tone, 0.96), 0);
  const cloth = pane(RED, 0.4);
  for (const e of [-1, 1]) quad(z + e * wide + (e > 0 ? 0 : wide * 0.34), z + e * wide - (e > 0 ? wide * 0.34 : 0), y0, y1, cloth, 0.01);
  if (Math.abs(kind) % 3 === 0) {
    const dark = pane(WARM[0] as Tone, 0.3);
    b.of('window').ball(x + side * 0.03, y0 + 0.75, z + 0.1, [0.02, 0.36, 0.3], dark, 10, 7);
    b.of('window').ball(x + side * 0.03, y0 + 0.1, z + 0.1, [0.02, 0.5, 0.5], dark, 10, 7);
  }
  const m = b.of('metal');
  for (const y of [y0, y1]) m.beam([x + side * 0.04, y, z + wide + 0.08], [x + side * 0.04, y, z - wide - 0.08], 0.14, 0.12, frame, 0.03);
  for (const e of [-1, 1]) m.beam([x + side * 0.04, y0, z + e * wide], [x + side * 0.04, y1, z + e * wide], 0.12, 0.14, frame, 0.03);
}

/** The horn of the post in brass: mouthpiece, coil and a wide bell. `at` gives the place of (right, up) on the wall, `dir` the direction to the right. */
export function hornOn(b: Bench, at: (u: number, v: number) => Point, dir: Point, size: number): void {
  const m = b.of('gold');
  const r = 0.075 * size;
  m.tube(Array.from({ length: 21 }, (_, i) => at(Math.sin(i * 0.3142) * 0.5 - 0.08, 0.14 - Math.cos(i * 0.3142) * 0.5)), r, 7, BRASS[1] as Tone);
  m.tube([at(-1.05, -0.36), at(0.2, -0.36)], r, 7, BRASS[1] as Tone);
  m.lathe(at(-1.12, -0.36), dir, [[-0.06 * size, r * 0.6], [0, r * 1.9], [0.08 * size, r * 1.7], [0.16 * size, r]], 9, BRASS[0] as Tone);
  m.lathe(at(0.16, -0.36), dir, [[0, r], [0.36 * size, r * 1.7], [0.6 * size, r * 3], [0.78 * size, r * 5.6], [0.8 * size, r * 5.2]], 14, BRASS[1] as Tone);
}

/** The same on a wall that looks to the side. */
export const horn = (b: Bench, [x, y, z]: Point, side: 1 | -1, size: number): void => hornOn(b, (u, v) => [x + side * 0.07, y + v * size, z - side * u * size], [0, 0, -side], size);
/** Wheels of an engine with their rods; `r`: size of the large ones. Between z0 (back) and z1 (front). */
export function drive(b: Bench, zs: readonly number[], r: number, small: readonly number[] = [], half = 2.15): void {
  const m = b.of('metal');
  for (const side of [-1, 1]) {
    for (const z of zs) {
      spoked(b, [side * half, r, z], r, 0.4, WHEEL[0] as Tone, STEEL[1] as Tone, 12);
      m.lathe([side * (half + 0.2), r + r * 0.4, z], [side, 0, 0], [[0, 0.24], [0.4, 0.2], [0.42, 0.01]], 10, STEEL[0] as Tone);
    }
    for (const z of small) spoked(b, [side * half, 0.85, z], 0.85, 0.34, WHEEL[0] as Tone, STEEL[1] as Tone, 8);
    const [first, last] = [zs[0] as number, zs[zs.length - 1] as number];
    pillow(m, [side * (half + 0.5), r * 1.4, (first + last) / 2], [0.16, 0.36, Math.abs(first - last) + 0.8], 0.06, STEEL[0] as Tone, { fine: 1 });
    const front = Math.min(first, last) - 3.4;
    rod(m, [side * (half + 0.62), r * 1.4, (first + last) / 2], [side * (half + 0.62), r + 0.1, front + 1], 0.13, STEEL[0] as Tone, 6);
    m.lathe([side * (half + 0.5), r + 0.1, front + 1.4], [0, 0, -1], [[0, 0.1], [0, 0.72], [0.2, 0.8], [2.4, 0.8], [2.6, 0.7], [2.6, 0.1]], 16, NAVY[1] as Tone);
    b.of('gold').lathe([side * (half + 0.5), r + 0.1, front - 0.9], [0, 0, -1], [[-0.2, 0.84], [0.1, 0.84]], 16, BRASS[0] as Tone);
  }
  for (const z of zs) rod(m, [-half, r, z], [half, r, z], 0.18, IRON[1] as Tone, 6);
}

/** A steam engine. The outline of its boiler is flat enough on top to run on it. */
export interface EngineOptions {
  /** Back and front end of the boiler. */
  from: number;
  to: number;
  /** Middle, half width and half height of the boiler. */
  y: number;
  w: number;
  h: number;
  body: readonly Tone[];
}

export function boiler(b: Bench, { from, to, y, w, h, body }: EngineOptions): void {
  const m = b.of('metal');
  const long = from - to;
  const box = to + Math.min(5, long * 0.22);
  hull(m, [{ z: from, y, w, h }, { z: box, y, w, h }], 2.7, body[0] as Tone);
  // Rings of brass, and the black smoke box in front with its round door.
  const rings = Math.max(2, Math.round((from - box) / 4.6));
  for (let i = 0; i <= rings; i++) {
    const z = from - 0.3 - (i * (from - box - 0.6)) / rings;
    hull(b.of('gold'), [{ z: z + 0.16, y, w: w + 0.01, h: h + 0.01 }, { z: z + 0.13, y, w: w + 0.06, h: h + 0.05 }, { z: z - 0.13, y, w: w + 0.06, h: h + 0.05 }, { z: z - 0.16, y, w: w + 0.01, h: h + 0.01 }], 2.7, BRASS[0] as Tone);
  }
  hull(m, [{ z: box, y, w: w + 0.1, h: h + 0.05 }, { z: to + 0.3, y, w: w + 0.1, h: h + 0.05 }, { z: to, y, w: w * 0.93, h: h * 0.93 }, { z: to - 0.12, y, w: 0.02, h: 0.02 }], 2.6, SOOT[0] as Tone);
  m.lathe([0, y, to - 0.05], [0, 0, -1], [[0, h * 0.78], [0.18, h * 0.74], [0.4, h * 0.42], [0.46, 0.01]], 24, SOOT[1] as Tone);
  b.of('gold').tube(ring(24, (a) => [Math.cos(a) * h * 0.79, y + Math.sin(a) * h * 0.79, to - 0.14]), 0.08, 6, BRASS[1] as Tone, { closed: true });
  b.of('gold').tube(ring(12, (a) => [Math.cos(a) * 0.42, y + Math.sin(a) * 0.42, to - 0.7]), 0.08, 6, BRASS[1] as Tone, { closed: true });
  rod(b.of('gold'), [0, y, to - 0.4], [0, y, to - 0.75], 0.1, BRASS[1] as Tone, 7);
}

/** A big lamp at the front of an engine. */
export function headlamp(b: Bench, [x, y, z]: Point, r = 0.5, dir = -1): void {
  b.of('gold').lathe([x, y, z], [0, 0, dir], [[0, r * 0.5], [0.1, r * 0.95], [r * 1.1, r * 1.05], [r * 1.2, r * 1.2], [r * 1.35, r * 1.1], [r * 1.2, r * 0.9]], 16, BRASS[1] as Tone);
  b.of('glow').lathe([x, y, z + dir * r * 1.15], [0, 0, dir], [[0, r * 0.94], [r * 0.24, r * 0.7], [r * 0.34, 0.01]], 16, new THREE.Color('#ffe3a0'));
}

/** A chimney with a crown of brass; its foot stands at y. */
export function chimney(b: Bench, [x, y, z]: Point, r: number, tall: number): void {
  b.of('metal').lathe([x, y, z], [0, 1, 0], [[-0.5, r * 1.5], [0, r * 1.35], [0.4, r * 0.98], [tall * 0.7, r * 0.86], [tall * 0.78, r * 0.92]], 20, SOOT[0] as Tone);
  b.of('gold').lathe([x, y, z], [0, 1, 0], [[tall * 0.74, r * 0.92], [tall * 0.8, r * 1.1], [tall * 0.9, r * 1.24], [tall * 0.97, r * 1.2], [tall, r * 1.06], [tall * 0.9, r * 0.8]], 20, BRASS[0] as Tone);
  b.of('claw').lathe([x, y + tall * 0.93, z], [0, 1, 0], [[0, r * 0.95], [0.02, 0.01]], 16, SOOT[2] as Tone);
}

/** A dome of brass. */
export function dome(b: Bench, [x, y, z]: Point, r: number, tall: number): void {
  b.of('gold').lathe([x, y, z], [0, 1, 0], [[-0.4, r * 1.35], [0, r * 1.15], [0.16, r], [tall * 0.55, r * 0.98], [tall * 0.82, r * 0.78], [tall * 0.97, r * 0.36], [tall, 0.01]], 22, BRASS[0] as Tone);
}

/** The cabin of an engine: a wide roof, windows with light, and fire inside. `top`: height of its roof. */
export function cabin(b: Bench, { z0, z1, half, top, floor, body }: { z0: number; z1: number; half: number; top: number; floor: number; body: readonly Tone[] }): void {
  const m = b.of('metal');
  const [mid, long] = [(z0 + z1) / 2, z0 - z1];
  const outline = roofline(half - 0.14, top).map(([x, y]): Section => [x, top - (top - y) * 0.72]);
  loft(m, outline, z0 + 0.5, z1 - 0.3, ROOF_TONE[0] as Tone, 1.05);
  for (const z of [z0 + 0.42, mid, z1 - 0.22]) loft(b.of('gold'), outline.map(([x, y]): Section => [x * 1.006, y + 0.035]), z + 0.1, z - 0.1, BRASS[0] as Tone);
  for (const side of [1, -1] as const) lid(m, outline, side > 0 ? z0 + 0.5 : z1 - 0.3, side, body[1] as Tone, 0.7);
  const eaves = top - 1.05;
  const sill = floor + (eaves - floor) * 0.48;
  for (const side of [-1, 1] as const) {
    const x = side * (half - 0.35);
    pillow(m, [x, (floor + sill) / 2, mid], [0.34, sill - floor, long], 0.08, body[0] as Tone, { fine: 1 });
    pillow(m, [x, eaves - 0.2, mid], [0.34, 0.7, long], 0.08, body[0] as Tone, { fine: 1 });
    for (const z of [z0 - 0.35, mid, z1 + 0.35]) pillow(m, [x, (floor + eaves) / 2, z], [0.36, eaves - floor, 0.7], 0.08, body[0] as Tone, { fine: 1 });
    pillow(b.of('gold'), [x + side * 0.16, sill + 0.03, mid], [0.12, 0.14, long * 0.96], 0.04, BRASS[0] as Tone, { fine: 1 });
    horn(b, [x + side * 0.18, (floor + sill) / 2, mid], side, 0.72);
  }
  // Front wall with two round windows, and a warm inside.
  pillow(m, [0, (floor + eaves) / 2, z1 + 0.2], [half * 1.7, eaves - floor, 0.4], 0.08, body[1] as Tone, { fine: 1 });
  for (const x of [-half * 0.56, half * 0.56]) {
    for (const dir of [-1, 1]) b.of('window').lathe([x, eaves - 0.95, z1 + 0.2 + dir * 0.18], [0, 0, dir], [[0, 0.5], [0.06, 0.46], [0.08, 0.01]], 16, WARM[1] as Tone);
    b.of('gold').lathe([x, eaves - 0.95, z1 + 0.02], [0, 0, -1], [[-0.06, 0.62], [0.12, 0.6], [0.14, 0.48]], 16, BRASS[1] as Tone);
  }
  b.of('window').quad([[-half * 0.5, floor + 0.3, z1 + 0.42], [half * 0.5, floor + 0.3, z1 + 0.42], [half * 0.5, sill + 0.5, z1 + 0.42], [-half * 0.5, sill + 0.5, z1 + 0.42]], new THREE.Color('#ff8a3a'), [1.1, 1.1, 0.5, 0.5]);
}

/** Front end of an engine: a beam with buffers, lamps, and a plough of bars. */
export function nose(b: Bench, z: number, half: number, y: number): void {
  const m = b.of('metal');
  pillow(m, [0, y, z + 0.3], [half * 2, 0.9, 0.7], 0.1, RED, { fine: 1 });
  for (const x of [-half * 0.68, half * 0.68]) {
    m.lathe([x, y, z], [0, 0, -1], [[0, 0.34], [0.6, 0.34], [0.62, 0.2], [1.1, 0.2], [1.1, 0.74], [1.24, 0.7], [1.3, 0.01]], 16, IRON[1] as Tone);
    headlamp(b, [x, y + 0.95, z + 0.4], 0.46);
  }
  for (let i = -3; i <= 3; i++) m.beam([i * half * 0.26, y - 0.4, z], [i * half * 0.2, 0.3, z - 1.5 + Math.abs(i) * 0.36], 0.16, 0.2, i % 2 ? WHITE : RED, 0.03);
}

/** A whole engine with its tender, for trains that stand or rush by: about 24 long, its middle at z = 0. */
export function engine(b: Bench, body: readonly Tone[] = NAVY, large = true): void {
  const k = large ? 1 : 0.92;
  // Tender.
  const m = b.of('metal');
  pillow(m, [0, 3.7, 8.6], [6.4, 3.4, 6.2], 0.14, body[0] as Tone, { fine: 1 });
  for (const y of [2.4, 5]) for (const x of [-3.24, 3.24]) pillow(b.of('gold'), [x, y, 8.6], [0.06, 0.1, 5.7], 0.02, BRASS[0] as Tone, { fine: 1 });
  coal(b, 2.9, 2.7, 6.1, 46, 1.2);
  bogie(b, 8.6);
  cabin(b, { z0: 5, z1: 0.6, half: 3.5, top: 8.6 * k, floor: 2.3, body });
  boiler(b, { from: 0.8, to: -11, y: 4.7, w: 2.5, h: 2.3, body });
  chimney(b, [0, 6.8, -8.9], 0.86, 2.4 * k);
  dome(b, [0, 6.9, -2.4], 1, 1.5);
  dome(b, [0, 6.9, -5.4], 0.72, 1.1);
  for (const side of [-1, 1]) {
    pillow(m, [side * 2.7, 2.75, -5], [1.5, 0.22, 12.6], 0.05, SOOT[1] as Tone, { fine: 1 });
    rod(b.of('gold'), [side * 2.6, 5.5, 0.6], [side * 2.4, 5.5, -10.6], 0.07, BRASS[1] as Tone, 6);
  }
  drive(b, [-0.6, -4.1], 1.7, [-9.4], 2.1);
  nose(b, -11.6, 3.1, 2);
  headlamp(b, [0, 7.3, -11], 0.56);
}

/** A wagon for goods: 'box' with a rounded roof, 'tank', or 'open' with something under a cloth. About `long` units. */
export function goodsWagon(b: Bench, z: number, long: number, kind: 'box' | 'tank' | 'open'): void {
  const m = b.of('metal');
  const h = long / 2;
  pillow(m, [0, 1.95, z], [6, 0.5, long], 0.08, SOOT[0] as Tone, { fine: 1 });
  for (const dz of [h - 2.4, -h + 2.4]) {
    for (const x of [-2.1, 2.1]) spoked(b, [x, 0.9, z + dz], 0.9, 0.34, WHEEL[1] as Tone, STEEL[1] as Tone, 6);
    rod(m, [-2.1, 0.9, z + dz], [2.1, 0.9, z + dz], 0.13, IRON[1] as Tone, 6);
  }
  if (kind === 'tank') {
    hull(m, [{ z: z + h - 0.3, y: 4.6, w: 0.02, h: 0.02 }, { z: z + h - 0.5, y: 4.6, w: 2.4, h: 2.2 }, { z: z + h - 1, y: 4.6, w: 2.7, h: 2.5 }, { z: z - h + 1, y: 4.6, w: 2.7, h: 2.5 }, { z: z - h + 0.5, y: 4.6, w: 2.4, h: 2.2 }, { z: z - h + 0.3, y: 4.6, w: 0.02, h: 0.02 }], 2.2, tones('#8f99b0')[0] as Tone);
    for (const dz of [-h * 0.6, 0, h * 0.6]) hull(b.of('gold'), [{ z: z + dz + 0.2, y: 4.6, w: 2.76, h: 2.56 }, { z: z + dz - 0.2, y: 4.6, w: 2.76, h: 2.56 }], 2.2, BRASS[2] as Tone);
    m.lathe([0, 7, z], [0, 1, 0], [[0, 0.8], [0.5, 0.8], [0.6, 0.6], [0.7, 0.01]], 16, IRON[2] as Tone);
    return;
  }
  const wood = b.of('wood');
  const tall = kind === 'box' ? 4.6 : 2;
  const tone = kind === 'box' ? tones('#a4533a', '#8f4632', '#b86247') : PLANK;
  for (let i = 0; i < Math.round(long / 0.9); i++) {
    const dz = -h + 0.5 + i * ((long - 0.1) / Math.round(long / 0.9));
    for (const side of [-1, 1]) pillow(wood, [side * 3.05, 2.2 + tall / 2, z + dz], [0.2, tall, 0.84], 0.04, tone[(i * 2) % 3] as Tone, { fine: 1 });
  }
  for (const side of [-1, 1]) pillow(wood, [0, 2.2 + tall / 2, z + side * (h - 0.1)], [6.1, tall, 0.2], 0.04, tone[1] as Tone, { fine: 1 });
  if (kind === 'box') {
    loft(m, roofline(3.2, 8).map(([x, y]): Section => [x, 8 - (8 - y) * 0.9]), z + h + 0.2, z - h - 0.2, tones('#5a6076')[0] as Tone);
    for (const side of [-1, 1]) {
      pillow(wood, [side * 3.2, 4.4, z], [0.2, 4, 2.6], 0.05, tone[2] as Tone, { fine: 1 });
      m.beam([side * 3.32, 2.6, z - 1.1], [side * 3.32, 6.2, z + 1.1], 0.16, 0.12, IRON[1] as Tone, 0.02);
    }
  } else {
    pillow(b.of('cloth'), [0, 4.5, z], [5.5, 2.2, long - 0.9], 0.8, tones('#5f7a5c')[0] as Tone, { fine: 3, full: 0.3 });
    for (const dz of [-h * 0.5, 0, h * 0.5]) b.of('cloth').tube([[-3, 4, z + dz], [-1.6, 5.75, z + dz], [1.6, 5.75, z + dz], [3, 4, z + dz]], 0.07, 6, CREAM[1] as Tone);
  }
}

/** Names of coaches in the library that stand beside the platforms. */
export const standing = {
  coach: (assets: Assets, livery: 'mail' | 'express' | 'local', long = 27, last = false): string =>
    forged(assets, `st_coach_${livery}${long}${last}`, (b) => coach(b, { long, livery: { mail: MAIL, express: EXPRESS, local: LOCAL }[livery], kind: livery === 'mail' ? 'mail' : 'people', last })),
  engine: (assets: Assets, livery: 'mail' | 'express' | 'local'): string => forged(assets, `st_engine_${livery}`, (b) => engine(b, { mail: NAVY, express: WINE, local: FOREST }[livery])),
  goods: (assets: Assets, kind: 'box' | 'tank' | 'open'): string => forged(assets, `st_goods_${kind}`, (b) => goodsWagon(b, 0, 14, kind)),
};
