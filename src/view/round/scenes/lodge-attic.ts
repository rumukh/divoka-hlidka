import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import { Mesher, type Point, type Tone } from '../../mesher';
import { canvas, printed } from '../../scenes/books-print';
import { part, skin, tone } from '../shapes';
import { masonry } from './lodge-furniture';
import { type Bench, box, BRASS, CREAM, curved, DARK, each, IRON, made, mix, moonbeam, nightPane, nth, OAK, PINE, RED, STONES, TAU } from './lodge-kit';
import type { Room } from './lodge-rooms';
import type { LodgeSite } from './lodge-site';
import { bigWheel, cottage, PAINT, pine, PIVOT } from './lodge-toys';

/** The attic below the great roof: forgotten toys in the moonlight, a railway that has never stopped, and the warm chimney of the bat. */

const [HALF, KNEE, RIDGE] = [19, 5.5, 29];
const RISE = (RIDGE - KNEE) / HALF;
/** Height of the roof at a distance from the middle. */
const roof = (x: number): number => RIDGE - Math.abs(x) * RISE;
/** The hole in the floor, from the start of the zone, and how deep it is. */
const HOLE = [70, 134] as const;
const DEEP = 7.5;
const SNOW = tone('#e8eefa');

// ------------------------------------------------------------------------------- along the walls

/** A teddy bear with a patch, sitting; 8 units high at size 1. */
function bear(bench: Bench, size: number, color: Tone, light: Tone): void {
  const m = bench('cloth');
  const plain = bench('skin');
  const p = (x: number, y: number, z: number): Point => [x * size, y * size, z * size];
  const ball = (x: number, y: number, z: number, a: number, b: number, c: number, shade: Tone, fine = 14): void => m.ball(x * size, y * size, z * size, [a * size, b * size, c * size], shade, fine, Math.round(fine * 0.7));
  ball(0, 2.5, 0, 2.1, 2.5, 1.9, color, 20);
  ball(0, 2.3, 0.75, 1.5, 1.8, 1.4, light, 18);
  ball(0, 6, 0.1, 1.85, 1.7, 1.65, color, 20);
  ball(0, 5.5, 1.5, 0.95, 0.75, 0.8, light);
  plain.ball(0, 5.9 * size, 2.2 * size, [0.36 * size, 0.26 * size, 0.24 * size], IRON[2] as Tone, 10, 7);
  plain.tube([p(0, 5.7, 2.32), p(0, 5.35, 2.3)], 0.06 * size, 5, IRON[2] as Tone);
  plain.tube(each(7).map((i) => p(Math.sin((i / 6 - 0.5) * 2) * 0.5, 5.3 - 0.16 * Math.cos((i / 6 - 0.5) * 2), 2.2)), 0.06 * size, 5, IRON[2] as Tone);
  for (const s of [-1, 1]) {
    ball(s * 1.45, 7.3, -0.1, 0.72, 0.75, 0.42, color);
    ball(s * 1.45, 7.25, 0.22, 0.46, 0.5, 0.26, light, 11);
    plain.lathe(p(s * 0.66, 6.3, 1.58), [s * 0.25, 0.1, 1], [[-0.1 * size, 0.27 * size], [0.05 * size, 0.27 * size], [0.1 * size, 0.2 * size], [0.06 * size, 0.001]], 12, IRON[2] as Tone);
    m.tube([p(s * 1.6, 4, 0.3), p(s * 2.6, 3, 0.9), p(s * 2.7, 1.9, 1.6)], (t) => (0.72 + 0.1 * Math.sin(t * 3)) * size, 12, color);
    m.tube([p(s * 1.1, 0.9, 0.6), p(s * 1.7, 0.85, 2.2), p(s * 1.95, 0.9, 3.5)], (t) => (0.95 + 0.08 * Math.sin(t * 3)) * size, 12, color);
    ball(s * 2, 1, 4.1, 0.9, 1.05, 0.5, light);
  }
  // Somebody has loved him very much: a patch, and stitches.
  box(m, size, 3.2 * size, 4.2 * size, 1.75 * size, 1.1 * size, 0.12 * size, PAINT[0] as Tone, 0.03);
  for (const i of each(5)) plain.beam(p(-0.5 + i * 0.22, 3.4 + i * 0.2, 2.06), p(-0.2 + i * 0.22, 3.2 + i * 0.2, 2.06), 0.05 * size, 0.05 * size, IRON[2] as Tone, 0.01);
}

/** A rocking horse. It looks to +X. */
function rocker(bench: Bench, size: number, color: Tone): void {
  const m = bench('skin');
  const wood = bench('wood');
  const wool = bench('cloth');
  const p = (x: number, y: number, z: number): Point => [x * size, y * size, z * size];
  for (const s of [-1, 1]) {
    wood.tube(each(11).map((i) => p(-3.2 + i * 0.64, 0.16 + 0.032 * (i - 5) ** 2, s * 0.95)), 0.17 * size, 7, PAINT[0] as Tone);
    for (const [x, lean] of [[1.3, 0.7], [-1.5, -0.6]] as const) m.tube([p(x, 3.2, s * 0.5), p(x + lean * 0.6, 1.9, s * 0.8), p(x + lean, 0.4, s * 0.95)], (t) => (0.42 - 0.2 * t) * size, 10, color);
    m.crystal(p(2.2, 6.4, s * 0.28), [-0.1, 1, s * 0.1], 0.6 * size, 0.18 * size, 5, color, color);
    m.ball(2.9 * size, 6 * size, s * 0.5 * size, 0.13 * size, IRON[2] as Tone, 8, 6);
  }
  for (const x of [-1.9, 1.9]) wood.beam(p(x, 0.42, -1.1), p(x, 0.42, 1.1), 0.3 * size, 0.24 * size, PAINT[0] as Tone, 0.04);
  m.tube([p(-2, 3.5, 0), p(-1, 3.4, 0), p(0.6, 3.4, 0), p(1.6, 3.7, 0)], (t) => (0.8 + 0.25 * Math.sin(t * 3.1)) * size, 16, color);
  m.tube([p(1.5, 3.8, 0), p(2.2, 5, 0), p(2.5, 5.9, 0)], (t) => (0.8 - 0.28 * t) * size, 13, color);
  m.tube([p(2.3, 6.1, 0), p(3.1, 5.6, 0), p(3.9, 5.1, 0)], (t) => (0.6 - 0.16 * t) * size, 12, color);
  // Mane and tail of wool, a saddle, and reins.
  for (const i of each(9)) wool.tube([p(2.3 - i * 0.12, 6.4 - i * 0.32, 0), p(1.7 - i * 0.1, 6.5 - i * 0.34, 0.1), p(1.3 - i * 0.06, 5.8 - i * 0.34, i % 2 ? 0.3 : -0.3)], 0.16 * size, 6, CREAM[0] as Tone);
  for (const i of each(5)) wool.tube([p(-2.2, 3.9, 0), p(-3.1, 3.8, (i - 2) * 0.12), p(-3.3, 2.2, (i - 2) * 0.2)], 0.16 * size, 6, CREAM[0] as Tone);
  wool.tube([p(-0.9, 3.5, 0), p(0.6, 3.5, 0)], 1.12 * size, 16, PAINT[2] as Tone, { caps: false });
  bench('gold').tube([p(3.4, 5.5, 0.42), p(2, 4.9, 0.8), p(1.1, 4.6, 0.3), p(2, 4.9, -0.8), p(3.4, 5.5, -0.42)], 0.05 * size, 5, BRASS[1] as Tone);
}

/** A tin soldier who has been standing at attention for fifty years. */
function soldier(bench: Bench, x: number, z: number, k: number, coat: Tone): void {
  const m = bench('skin');
  const p = (a: number, b: number, c: number): Point => [x + a * k, b * k, z + c * k];
  const line = (rows: readonly (readonly [number, number])[]): [number, number][] => rows.map(([a, b]) => [a * k, b * k]);
  m.lathe(p(0, 0, 0), [0, 1, 0], line([[0, 0.75], [0.16, 0.72], [0.18, 0.001]]), 16, tone('#4f7a44'));
  for (const s of [-1, 1]) {
    m.tube([p(s * 0.18, 0.16, 0), p(s * 0.18, 1.3, 0)], 0.17 * k, 8, CREAM[1] as Tone);
    m.ball(...p(s * 0.18, 0.24, 0.1), [0.17 * k, 0.12 * k, 0.26 * k], IRON[2] as Tone, 7, 5);
    m.tube([p(s * 0.42, 2.2, 0), p(s * 0.54, 1.7, 0.02), p(s * 0.46, 1.25, 0.06)], 0.12 * k, 7, coat);
    bench('gold').ball(...p(s * 0.42, 2.26, 0), [0.18 * k, 0.09 * k, 0.16 * k], BRASS[1] as Tone, 8, 5);
  }
  m.lathe(p(0, 1.2, 0), [0, 1, 0], line([[0, 0.42], [0.3, 0.34], [0.8, 0.42], [1.1, 0.3], [1.2, 0.12]]), 13, coat);
  m.ball(...p(0, 2.72, 0), [0.29 * k, 0.33 * k, 0.29 * k], tone('#f0c49a'), 11, 8);
  bench('cloth').lathe(p(0, 2.86, 0), [0, 1, 0], line([[0, 0.36], [0.2, 0.42], [0.75, 0.4], [0.95, 0.24], [1, 0.001]]), 13, IRON[2] as Tone);
  m.tube([p(-0.16, 2.6, 0.27), p(0, 2.56, 0.31), p(0.16, 2.6, 0.27)], 0.05 * k, 5, DARK[2] as Tone);
  bench('wood').tube([p(0.6, 0.6, 0.12), p(0.6, 3.3, 0.02)], 0.06 * k, 6, OAK[2] as Tone);
}

/** A house for dolls: its front is open, and there is light on both floors. */
function dollhouse(bench: Bench): void {
  const wood = bench('wood');
  const m = bench('skin');
  const [w, h, d] = [3.6, 3.1, 2.2];
  const papers = [tone('#d8a0a8'), tone('#a8c0d8'), tone('#d8c88a'), tone('#a8c8a0')];
  for (const [j, y] of [0.5, 0.5 + h].entries()) {
    for (const [i, x] of [-w / 2, w / 2].entries()) {
      const [a, b] = [x - w / 2 + 0.1, x + w / 2 - 0.1];
      bench('cloth').quad([[a, y, -d + 0.1], [b, y, -d + 0.1], [b, y + h - 0.2, -d + 0.1], [a, y + h - 0.2, -d + 0.1]], nth(papers, i + j * 2), 1.25);
      bench('glow').ball(x, y + h - 0.7, -d + 1.1, 0.2, tone('#d89a40'), 9, 7);
      if ((i + j) % 2) {
        box(m, x, y, y + 0.7, -d + 0.8, 1.5, 0.9, PAINT[0] as Tone, 0.05);
        box(m, x, y + 0.6, y + 1.5, -d + 0.4, 1.5, 0.2, PAINT[0] as Tone, 0.05);
      } else {
        m.lathe([x, y, -d + 1], [0, 1, 0], [[0, 0.3], [0.1, 0.1], [0.8, 0.1], [0.86, 0.75], [0.94, 0.75], [0.95, 0.001]], 14, OAK[1] as Tone);
        m.lathe([x, y + 0.95, -d + 1], [0, 1, 0], [[0, 0.14], [0.2, 0.22], [0.34, 0.16], [0.36, 0.001]], 10, PAINT[2] as Tone);
      }
    }
    box(wood, 0, y - 0.24, y, -d / 2 + 0.2, w * 2 + 0.3, d + 0.6, CREAM[0] as Tone, 0.05, j);
  }
  const top = 0.5 + h * 2;
  for (const x of [-w, 0, w]) box(wood, x, 0.3, top, -d / 2 + 0.2, 0.24, d + 0.5, (x === 0 ? CREAM[1] : PAINT[2]) as Tone, 0.05, x);
  for (const s of [-1, 1]) wood.beam([s * (w + 0.6), top - 0.2, -d / 2 + 0.2], [0, top + 2.5, -d / 2 + 0.2], 0.3, d + 1.2, PAINT[0] as Tone, 0.06, s);
  m.quad([[-w + 0.2, top, 0.4], [w - 0.2, top, 0.4], [0, top + 2.2, 0.4], [0, top + 2.2, 0.4]], CREAM[0] as Tone);
  bench('glow').lathe([0, top + 0.8, 0.42], [0, 0, 1], [[0, 0.5], [0.03, 0.001]], 16, tone('#c8882e'));
  box(wood, 0, 0, 0.3, -d / 2 + 0.2, w * 2 + 0.8, d + 1, OAK[2] as Tone, 0.06);
}

/** Smaller things: a ball, a top, a drum, a duck on wheels, skittles. */
function trinket(bench: Bench, kind: number, x: number, z: number, k: number): void {
  const m = bench('skin');
  const gold = bench('gold');
  const line = (rows: readonly (readonly [number, number])[]): [number, number][] => rows.map(([a, b]) => [a * k, b * k]);
  if (kind === 0) m.lathe([x, 0, z], [0.3, 1, 0.2], line(each(13).map((i) => [1 - Math.cos((i / 12) * Math.PI), Math.max(0.001, Math.sin((i / 12) * Math.PI))] as const)), 22, (_t, i) => nth([PAINT[0], PAINT[0], CREAM[1], CREAM[1], PAINT[2], PAINT[2]] as Tone[], i));
  else if (kind === 1) m.lathe([x, 0, z], [0.35, 1, 0.1], line(curved([[0, 0.02], [0.35, 0.3], [0.9, 1.15], [1.15, 1.2], [1.5, 0.6], [1.8, 0.16], [2.6, 0.12], [2.7, 0.2], [2.8, 0.001]])), 24, (t) => nth([PAINT[1], PAINT[0], PAINT[3], CREAM[1], PAINT[2], BRASS[1]] as Tone[], Math.floor(t * 6)));
  else if (kind === 2) {
    bench('cloth').lathe([x, 0, z], [0, 1, 0], line([[0, 1.1], [0.16, 1.2], [0.18, 1.1], [1.3, 1.1], [1.32, 1.2], [1.5, 1.16], [1.5, 0.001]]), 28, (_t, i) => nth([PAINT[1], PAINT[1], PAINT[2], PAINT[2], PAINT[1], PAINT[1], CREAM[1]] as Tone[], i));
    const on = (a: number, y: number): Point => [x + Math.cos(a) * 1.13 * k, y * k, z + Math.sin(a) * 1.13 * k];
    for (const i of each(9)) gold.tube([on((i / 9) * TAU, 0.2), on(((i + 0.5) / 9) * TAU, 1.3)], 0.05 * k, 4, BRASS[1] as Tone);
    for (const s of [-1, 1]) bench('wood').tube([[x - 0.7 * k, 1.58 * k, z + s * 0.2 * k], [x + k, 1.62 * k, z - s * 0.4 * k]], 0.07 * k, 6, PINE[1] as Tone);
  } else if (kind === 3) {
    m.ball(x, 1.05 * k, z, [1.1 * k, 0.75 * k, 0.75 * k], PAINT[1] as Tone, 16, 11);
    m.ball(x + 0.95 * k, 2.05 * k, z, 0.55 * k, PAINT[1] as Tone, 14, 10);
    m.crystal([x + 1.4 * k, 2 * k, z], [1, -0.05, 0], 0.6 * k, 0.24 * k, 4, PAINT[5] as Tone, PAINT[5] as Tone);
    for (const s of [-1, 1]) {
      m.ball(x + 1.2 * k, 2.25 * k, z + s * 0.42 * k, 0.1 * k, IRON[2] as Tone, 7, 5);
      for (const a of [-0.6, 0.6]) m.lathe([x + a * k, 0.36 * k, z + s * 0.62 * k], [0, 0, s], line([[0, 0.36], [0.14, 0.36], [0.15, 0.001]]), 14, PAINT[0] as Tone);
    }
  } else {
    for (const [i, [a, b]] of ([[0, 0], [0.8, 0.5], [0.8, -0.5], [1.6, 0], [1.6, 1], [1.6, -1]] as const).entries()) m.lathe([x + a * k, 0, z + b * k], [0, 1, 0], line(curved([[0, 0.26], [0.4, 0.34], [1, 0.16], [1.3, 0.22], [1.6, 0.18], [1.66, 0.001]])), 12, (t) => (t > 0.5 && t < 0.62 ? (PAINT[0] as Tone) : nth([PINE[1], CREAM[1]] as Tone[], i)));
    m.ball(x - 1.2 * k, 0.36 * k, z + 0.6 * k, 0.36 * k, PAINT[2] as Tone, 12, 9);
  }
}

/** A star of golden paper on a thread that is `long`. */
function paperStar(bench: Bench, x: number, y: number, z: number, r: number, long: number, color: Tone, turn = 0): void {
  const m = bench('gold');
  const at = (i: number): Point => {
    const a = (i / 10) * TAU + Math.PI / 2;
    const q = i % 2 ? r * 0.44 : r;
    return [x + Math.cos(a) * q * Math.cos(turn), y + Math.sin(a) * q, z + Math.cos(a) * q * Math.sin(turn)];
  };
  for (const s of [1, -1]) {
    const tip: Point = [x - s * 0.24 * r * Math.sin(turn), y, z + s * 0.24 * r * Math.cos(turn)];
    for (const i of each(10)) {
      const [a, b] = s > 0 ? [at(i), at(i + 1)] : [at(i + 1), at(i)];
      m.quad([tip, a, b, b], color, i % 2 ? 1.1 : 0.8);
    }
  }
  bench('cloth').tube([[x, y + r, z], [x, y + r + long, z]], 0.025, 4, CREAM[1] as Tone, { caps: false });
}

/** A balloon with a basket, as large as a wardrobe. Its basket is at the origin. */
function balloon(bench: Bench, k: number): void {
  const cloth = bench('cloth');
  const gores = 12;
  const line = curved([[3, 0.5], [3.8, 1.3], [5.4, 2.5], [7.2, 2.9], [8.8, 2.4], [9.8, 1.2], [10.1, 0.001]], 3);
  for (const i of each(gores)) {
    const [a, b] = [(i / gores) * TAU, ((i + 1) / gores) * TAU];
    for (let j = 0; j < line.length - 1; j++) {
      const [[y0, r0], [y1, r1]] = [line[j], line[j + 1]] as [[number, number], [number, number]];
      const at = (angle: number, r: number, y: number): Point => [Math.cos(angle) * r * k, y * k, Math.sin(angle) * r * k];
      cloth.quad([at(b, r0, y0), at(a, r0, y0), at(a, r1, y1), at(b, r1, y1)], nth([PAINT[0], CREAM[1], PAINT[2], CREAM[0]] as Tone[], i), 0.8 + 0.03 * y0);
    }
  }
  bench('bark|still').lathe([0, 0, 0], [0, 1, 0], [[0, 0.7 * k], [0.9 * k, 0.86 * k], [1 * k, 0.92 * k], [0.94 * k, 0.76 * k], [0.2 * k, 0.6 * k]], 12, OAK[1] as Tone);
  for (const i of each(6)) cloth.tube([[Math.cos((i / 6) * TAU) * 0.8 * k, 0.9 * k, Math.sin((i / 6) * TAU) * 0.8 * k], [Math.cos((i / 6) * TAU) * 0.7 * k, 3.1 * k, Math.sin((i / 6) * TAU) * 0.7 * k]], 0.04 * k, 4, PINE[1] as Tone);
}

/** A kite with a tail of bows, in the plane z = 0. */
function kite(bench: Bench, r: number): void {
  const m = bench('cloth');
  const corners: readonly Point[] = [[0, r, 0], [-r * 0.66, r * 0.2, 0], [0, -r * 0.9, 0], [r * 0.66, r * 0.2, 0]];
  for (const i of each(4)) m.quad([[0, r * 0.2, 0.16], corners[i] as Point, corners[(i + 1) % 4] as Point, corners[(i + 1) % 4] as Point], nth(PAINT, i * 2));
  const tail = each(12).map((i): Point => [Math.sin(i * 0.8) * 0.5, -r * 0.9 - i * 0.55, 0.05]);
  m.tube(tail, 0.03, 4, CREAM[1] as Tone);
  for (const [i, [x, y, z]] of tail.entries()) if (i % 2) for (const s of [-1, 1]) m.quad([[x, y, z], [x + s * 0.4, y - s * 0.2, z], [x + s * 0.4, y + s * 0.2, z], [x + s * 0.4, y + s * 0.2, z]], nth(PAINT, i));
}

// ----------------------------------------------------------------------------- the land of the train

/** Pages of an old newspaper, glued one over another. */
const newsprint = (): string =>
  printed(
    'newsprint',
    () => {
      const size = 512;
      const pen = canvas(size, size, '#f4eee0');
      for (const i of each(30)) {
        const [x, y] = [((i * 0.618) % 1) * size, ((i * 0.381) % 1) * size];
        for (const [dx, dy] of [[0, 0], [-size, 0], [0, -size], [-size, -size]] as const) {
          pen.save();
          pen.translate(x + dx + 60, y + dy + 60);
          pen.rotate(Math.sin(i * 7.7) * 0.9);
          pen.fillStyle = nth(['#f8f3e6', '#ece4d2', '#fffaf0', '#e4dcc8'], i);
          pen.fillRect(-74, -58, 148, 116);
          pen.fillStyle = 'rgba(50, 46, 60, 0.2)';
          for (const column of [-62, 6]) for (const k of each(13)) pen.fillRect(column, -48 + k * 8, 40 + ((k * 13 + i * 7) % 16), 2.6);
          if (i % 4 === 0) pen.fillRect(-62, -52, 120, 9);
          pen.restore();
        }
      }
      return pen.canvas;
    },
    { name: 'cap', tile: [6, 6], fromTop: true },
  );

/**
 * A mountain of papier mâché right across the attic, with a tunnel for the train. Local: the middle of the rails below its front is the
 * origin, -Z leads through the tunnel.
 */
function mountain(half: number, tall: number, long: number): THREE.Mesh {
  const [slope, inside, leg] = [7, 3, 4];
  const [wide, high] = [7, 9.4];
  const sides = 44;
  const g = skin(
    inside + slope * 2 + 1,
    sides,
    (i, k, out) => {
      // Two feet stand in the valley, and the arch begins at the height of the rails.
      const foot = k < leg ? k / leg : k > sides - leg ? (sides - k) / leg : 1;
      const a = Math.PI * (1 - Math.min(1, Math.max(0, (k - leg) / (sides - leg * 2))));
      const [cos, sin] = [Math.cos(a), Math.max(0, Math.sin(a))];
      const under = -DEEP * (1 - foot);
      const [x0, y0] = [cos * wide, under + high * sin ** 0.72];
      if (i <= inside) {
        out.set(x0, y0, -long * (1 - i / inside));
        return;
      }
      const front = i <= inside + slope;
      const t = front ? (i - inside) / slope : 1 - (i - inside - slope) / slope;
      const [x1, y1] = [cos * half, under + tall * sin ** 0.85 * (0.86 + 0.16 * Math.sin(a * 5 + 1) + 0.07 * Math.sin(a * 11))];
      const rough = Math.sin(t * Math.PI) * 2.6;
      const n = fbm(k * 0.7 + (front ? 0 : 9), t * 5, 3, 3);
      const n2 = fbm(k * 0.9 + 20, t * 4 + (front ? 0 : 7), 1, 3);
      const face = front ? 1 : -1;
      out.set(mix(x0, x1, t) + n * rough, mix(y0, y1, t) + n2 * rough, (front ? 0 : -long) - face * (long / 2) * (t + 0.05 * Math.sin(t * 22 + k)) + face * n * rough * 0.7);
    },
    (i, k, place, out) => {
      if (i < inside) {
        out.copy(tone('#6a5a5e')).multiplyScalar(0.75);
        return;
      }
      const at = place.y + 1.6 * Math.sin(k * 1.9) + 1.2 * Math.sin(place.x * 0.9);
      if (at > tall * 0.6) out.copy(SNOW);
      else out.copy(nth(at > 2.4 ? [tone('#8a8094'), tone('#9a8a92'), tone('#786f88')] : [tone('#6a9a4e'), tone('#5a8a48'), tone('#7aa858')], k + i));
      out.multiplyScalar(0.92 + 0.12 * Math.sin(k * 2.7 + i));
    },
    true,
  );
  // With edges, as wire and paper make them.
  const facets = g.toNonIndexed();
  facets.computeVertexNormals();
  g.dispose();
  return part(facets, 'cap', newsprint());
}

/** Green felt over boxes and books: the land below the railway, with a river of cellophane. */
function valley(room: Room, at: (rel: number) => number): void {
  const long = HOLE[1] - HOLE[0];
  /** Distance from the river, which comes out of one wall and vanishes in the other. */
  const river = (x: number, z: number): number => Math.abs(x + (z + 12) * 3) / 3.16;
  const high = (x: number, z: number): number => {
    const bank = THREE.MathUtils.smoothstep(river(x, z), 1.2, 3.4);
    return -DEEP - 0.9 + bank * (0.9 + 4.4 * Math.abs(x / HALF) ** 2.6 + 0.9 * fbm(x * 0.16, z * 0.16, 4, 2));
  };
  const land = room.place(undefined, [0, 0, -at(HOLE[0])], 0, false);
  const m = new Mesher();
  const [columns, rows] = [30, Math.round(long / 2)];
  const point = (i: number, j: number): number => {
    const [x, z] = [mix(-HALF, HALF, i / columns), (-j / rows) * long];
    const e = 0.4;
    const [nx, nz] = [high(x - e, z) - high(x + e, z), high(x, z - e) - high(x, z + e)];
    const n = Math.hypot(nx, 2 * e, nz);
    const color = river(x, z) < 2.6 ? tone('#d8c490') : nth([tone('#6f9a4c'), tone('#7aa654'), tone('#648f46')], i * 3 + j);
    return m.vertex(x, high(x, z), z, nx / n, (2 * e) / n, nz / n, x, z, color, 0.94 + 0.1 * Math.sin(i * 2.1 + j * 1.3));
  };
  const grid = each(rows + 1).map((j) => each(columns + 1).map((i) => point(i, j)));
  for (const j of each(rows)) for (const i of each(columns)) {
    const [a, b, c, d] = [grid[j]?.[i], grid[j]?.[i + 1], grid[j + 1]?.[i + 1], grid[j + 1]?.[i]] as [number, number, number, number];
    m.triangle(a, b, c);
    m.triangle(a, c, d);
  }
  land.add(part(m.geometry(), 'cloth'));
  const water = land.bench('glass');
  for (const i of each(12)) {
    const [x0, x1] = [mix(-HALF, HALF, i / 12), mix(-HALF, HALF, (i + 1) / 12)];
    const z = (x: number): number => -x / 3 - 12;
    water.quad([[x0, -DEEP - 0.35, z(x0) + 1.9], [x1, -DEEP - 0.35, z(x1) + 1.9], [x1, -DEEP - 0.35, z(x1) - 1.9], [x0, -DEEP - 0.35, z(x0) - 1.9]], tone('#3f7fc0'), 1.1);
  }
  const lit: [number, number, number, number][] = [];
  // A village on each side of the mountain, a church, trees and lanterns.
  for (const i of each(30)) {
    const x = (i % 2 ? 1 : -1) * (4.6 + 12.4 * ((i * 0.618) % 1));
    const z = i < 12 ? -2.2 - 18 * ((i * 0.381) % 1) : -43 - 18 * ((i * 0.381) % 1);
    if (river(x, z) < 3.2) continue;
    cottage(land.bench, x, high(x, z) - 0.15, z, 1.15 + 0.35 * ((i * 0.27) % 1), i * 1.7, i);
    if (i % 3 === 0) lit.push([x + 1.6, high(x + 1.6, z + 1) + 1.7, z + 1, 0.5]);
  }
  const [cx, cz] = [-6.8, -56];
  const foot = high(cx, cz);
  const stone = land.bench('skin');
  box(stone, cx, foot - 0.3, foot + 5, cz, 1.9, 1.9, CREAM[0] as Tone, 0.08);
  box(stone, cx, foot - 0.3, foot + 2.4, cz - 3, 2.6, 4.4, CREAM[1] as Tone, 0.08);
  for (const s of [-1, 1]) stone.beam([cx + s * 1.6, foot + 2.2, cz - 3], [cx, foot + 3.8, cz - 3], 0.16, 4.7, PAINT[0] as Tone, 0.03);
  stone.crystal([cx, foot + 5, cz], [0, 1, 0], 3.4, 1.5, 4, PAINT[0] as Tone, PAINT[0] as Tone, Math.PI / 4, 0.1, 0.5);
  box(land.bench('glow'), cx, foot + 3.6, foot + 4.4, cz + 0.98, 0.7, 0.04, tone('#c8882e'), 0.01);
  for (const i of each(64)) {
    const x = (i % 2 ? 1 : -1) * (3.8 + 14.4 * ((i * 0.754) % 1));
    const z = -1.5 - 61 * ((i * 0.569) % 1);
    if (river(x, z) < 2.8 || (z < -22 && z > -42 && Math.abs(x) < 8)) continue;
    pine(land.bench, x, high(x, z) - 0.1, z, 1 + 0.9 * ((i * 0.317) % 1), i);
  }
  land.burn(lit);
  land.add((() => {
    const rock = mountain(HALF - 0.4, 16.5, 17);
    rock.position.set(0, 0, -23);
    return rock;
  })());

  // The viaduct from one hill to the other.
  const way = room.place(undefined, [0, 0, -at(HOLE[0] - 4)]);
  const wood = way.bench('skin');
  const total = long + 9;
  for (const i of each(Math.round(total / 6))) {
    const step = total / Math.round(total / 6);
    const z = -(i + 0.5) * step;
    box(wood, 0, -0.62, 0.02, z, 5, step + 0.02, nth([tone('#c0a88c'), tone('#b09a80')], i), 0.05);
    for (const s of [-1, 1]) box(wood, s * 2.5, -0.5, 0.12, z, 0.3, step, tone('#d0a868'), 0.05);
    if (i * step < 4 || i * step > total - 5) continue;
    box(wood, 0, -DEEP - 1, -0.5, z, 3.8, 1.3, tone('#a8907a'), 0.12);
    for (const s of [-1, 1]) for (const k of each(4)) {
      const [a, b] = [(k / 4) * (Math.PI / 2), ((k + 1) / 4) * (Math.PI / 2)];
      const r = step / 2 - 0.65;
      const on = (angle: number): Point => [0, -0.6 - r + r * Math.sin(angle), z + s * (0.65 + r - r * Math.cos(angle))];
      wood.beam(on(a), on(b), 0.42, 3.8, tone('#c0a88c'), 0.06);
    }
  }
}

// ------------------------------------------------------------------------------------- the roof

/** A place on a side of the roof: `u` 0 at the eaves, 1 at the ridge. */
const onRoof = (side: number, u: number, z: number, inner = 0): Point => {
  const n = Math.hypot(RISE, 1);
  return [side * (HALF * (1 - u) - (inner * RISE) / n), KNEE + (RIDGE - KNEE) * u - inner / n, z];
};

interface Skylight {
  side: -1 | 1;
  /** Its middle, from the start of the room. */
  at: number;
}
/** Rows of boards of the roof, and those that a skylight takes. */
const ROWS = 10;
const LIGHT = [2, 5] as const;
const WIDE = 6;

function timbers(room: Room, open: readonly (readonly [number, number])[], lights: readonly Skylight[], night: THREE.Material): void {
  const { bench } = room.place();
  const wood = bench('wood');
  const { long } = room;
  for (const side of [-1, 1] as const) {
    for (const row of each(ROWS)) {
      const cuts = row >= LIGHT[0] && row < LIGHT[1] ? lights.filter((light) => light.side === side).map(({ at }) => [at - WIDE / 2, at + WIDE / 2] as const).sort((p, q) => p[0] - q[0]) : [];
      let from = 0;
      for (const [a, b] of [...cuts, [long, long] as const]) {
        const count = Math.max(1, Math.round((a - from) / 11));
        if (a > from + 0.1) for (const i of each(count)) {
          const [z0, z1] = [-mix(from, a, i / count), -mix(from, a, (i + 1) / count)];
          const [u0, u1] = [row / ROWS + 0.002, (row + 1) / ROWS - 0.002];
          const corners: readonly [Point, Point, Point, Point] = side < 0 ? [onRoof(-1, u1, z0), onRoof(-1, u0, z0), onRoof(-1, u0, z1), onRoof(-1, u1, z1)] : [onRoof(1, u0, z0), onRoof(1, u1, z0), onRoof(1, u1, z1), onRoof(1, u0, z1)];
          wood.quad(corners, nth(DARK, row * 3 + i), 0.86 + 0.14 * Math.sin(row * 2.7 + i * 1.9), [row * 1.7, i * 3.3]);
        }
        from = b;
      }
    }
    // Rafters, purlins, and posts that carry them.
    for (const i of each(Math.floor(long / 8.6))) {
      const z = -(i + 0.5) * 8.6;
      if (lights.some((light) => light.side === side && Math.abs(light.at + z) < WIDE / 2 + 0.6)) continue;
      wood.beam(onRoof(side, 0, z, 0.35), onRoof(side, 1, z, 0.35), 0.8, 0.7, nth(OAK, i * 3), 0.12, i);
    }
    for (const i of each(Math.round(long / 12))) {
      const [z0, z1] = [(-i * long) / Math.round(long / 12), (-(i + 1) * long) / Math.round(long / 12)];
      wood.beam(onRoof(side, 0.6, z0, 0.9), onRoof(side, 0.6, z1, 0.9), 1, 1, nth(OAK, i + 2), 0.14, i);
      wood.beam(onRoof(side, 0.02, z0, 0.6), onRoof(side, 0.02, z1, 0.6), 0.9, 0.9, nth(DARK, i + 1), 0.12, i);
      wood.quad(side < 0 ? [[-HALF, 0, z0], [-HALF, 0, z1], [-HALF, KNEE, z1], [-HALF, KNEE, z0]] : [[HALF, 0, z1], [HALF, 0, z0], [HALF, KNEE, z0], [HALF, KNEE, z1]], nth(DARK, i), 0.9, [i * 2.1, 0]);
    }
    for (const i of each(Math.round(long / 25.8))) {
      const z = -(i + 0.5) * 25.8 - 4.3;
      if (open.some(([a, b]) => -z > a - 2 && -z < b + 2) || -z > long - 4) continue;
      const x = side * 13.6;
      box(wood, x, 0, roof(x) - 0.4, z, 1.1, 1.1, nth(OAK, i + 1), 0.16, i);
      box(wood, x, 0, 0.8, z, 1.7, 1.7, nth(DARK, i), 0.12, i);
      wood.beam([x, 6.4, z], [x - side * 3.8, roof(x - side * 3.8) - 0.6, z], 0.7, 0.7, nth(OAK, i + 2), 0.12, i);
      for (const k of [-1, 1]) wood.beam([x, 7, z], [x, roof(x) - 0.8, z + k * 4], 0.6, 0.6, nth(OAK, i + 3), 0.1, i);
    }
  }
  for (const i of each(Math.round(long / 17.2))) {
    const z = -(i + 0.25) * 17.2;
    box(wood, 0, 22.2, 23.1, z, (RIDGE - 22.2) / RISE * 2, 0.8, nth(OAK, i), 0.12, i);
    wood.beam([0, 23, z], [0, RIDGE - 0.4, z], 0.8, 0.8, nth(OAK, i + 1), 0.12);
  }
  for (const i of each(Math.round(long / 12))) box(wood, 0, RIDGE - 1.1, RIDGE - 0.1, -(i + 0.5) * (long / Math.round(long / 12)), 0.9, long / Math.round(long / 12), nth(DARK, i), 0.12, i);

  for (const { side, at } of lights) {
    const [u0, u1] = [LIGHT[0] / ROWS, LIGHT[1] / ROWS];
    const [z0, z1] = [-(at - WIDE / 2), -(at + WIDE / 2)];
    const [a, b, c, d] = side < 0 ? [onRoof(-1, u1, z0), onRoof(-1, u0, z0), onRoof(-1, u0, z1), onRoof(-1, u1, z1)] : [onRoof(1, u0, z0), onRoof(1, u1, z0), onRoof(1, u1, z1), onRoof(1, u0, z1)];
    const glass = new Mesher();
    glass.quad([a, b, c, d], CREAM[1] as Tone);
    const g = glass.geometry();
    // Four panes along the roof, three across: frost grows from their edges.
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 4, 0, 4, 3, 0, 3], 2));
    const n = side * -0.4;
    room.extra(undefined, g.translate(-n * 0.8, 0.3, 0), night);
    for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]] as const) wood.beam(p, q, 0.7, 0.7, PINE[2] as Tone, 0.1);
    for (const k of [1, 2, 3]) wood.beam(onRoof(side, mix(u0, u1, k / 4), z0), onRoof(side, mix(u0, u1, k / 4), z1), 0.24, 0.3, PINE[0] as Tone, 0.04);
    for (const k of [1, 2]) wood.beam(onRoof(side, u0, mix(z0, z1, k / 3)), onRoof(side, u1, mix(z0, z1, k / 3)), 0.24, 0.3, PINE[0] as Tone, 0.04);
  }
}

/** The end of the attic: a gable with a round window as large as the moon. */
function gable(room: Room, night: THREE.Material): void {
  const { bench } = room.place('end');
  const wood = bench('wood');
  const [y0, r] = [14.6, 6];
  const wide = 1.9;
  for (const i of each(20)) {
    const x = -HALF + (i + 0.5) * wide;
    const top = roof(x) + 0.6;
    const cut = Math.abs(x) < r ? Math.sqrt(r * r - Math.max(0, Math.abs(x) - wide / 2) ** 2) - 0.1 : 0;
    const color = nth(DARK, i * 3);
    if (cut > 0) {
      box(wood, x, 0, y0 - cut, 0, wide - 0.04, 0.6, color, 0.08, i);
      if (top > y0 + cut) box(wood, x, y0 + cut, top, 0, wide - 0.04, 0.6, color, 0.08, i + 3);
    } else box(wood, x, 0, top, 0, wide - 0.04, 0.6, color, 0.08, i);
  }
  const on = (a: number, k: number): Point => [Math.cos(a) * r * k, y0 + Math.sin(a) * r * k, 0.3];
  wood.tube(each(40).map((i) => on((i / 40) * TAU, 1)), 0.62, 8, PINE[2] as Tone, { closed: true });
  wood.tube(each(24).map((i) => on((i / 24) * TAU, 0.34)), 0.2, 6, PINE[0] as Tone, { closed: true });
  for (const i of each(8)) wood.beam(on((i / 8) * TAU, 0.34), on((i / 8) * TAU, 1), 0.26, 0.3, PINE[0] as Tone, 0.04);
  const glass = new THREE.CircleGeometry(r, 36);
  const uv = glass.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.5);
  room.extra('end', glass.translate(0, y0, 0), night);
}

// ------------------------------------------------------------------------------------- the room

/** A lantern on a rope from the roof; returns where its light is. */
function lantern(site: LodgeSite, room: Room, z: number, x: number, y: number, radius: number, power = 1): void {
  const spot = room.place(undefined, [x, y, z]);
  const iron = spot.bench('metal');
  spot.bench('cloth').tube([[0, 1.7, 0], [0, roof(x) - y, 0]], 0.05, 5, PINE[2] as Tone, { caps: false });
  for (const [low, a, b] of [[0.95, 0.75, 0.1], [-0.95, 0.62, 0.5]] as const) iron.lathe([0, low, 0], [0, 1, 0], [[0, a], [0.14, a], [0.5, b], [0.6, 0.001]], 8, IRON[1] as Tone);
  for (const i of each(4)) iron.beam([Math.cos((i / 4) * TAU) * 0.55, -0.8, Math.sin((i / 4) * TAU) * 0.55], [Math.cos((i / 4) * TAU) * 0.62, 1, Math.sin((i / 4) * TAU) * 0.62], 0.07, 0.07, IRON[0] as Tone, 0.01);
  spot.burn([[0, -0.35, 0, 1]]);
  site.lamp(spot.at(0, -0.6, 0), '#ffb260', radius, power, 0.08, 4);
}

export function attic(site: LodgeSite): void {
  const zone = site.span('attic');
  const loft = site.span('loft');
  const salon = site.span('salon');
  const from = zone.from + 13.4;
  const hatch = [salon.from + 11.6 - from, salon.from + 45.6 - from] as const;
  const room = site.room(from, salon.from + 54, HALF, RIDGE, { seen: [from - 60, salon.from + 50], floor: loft.floor, moonlit: true });
  const { long } = room;
  const at = (rel: number): number => rel - 13.4;
  const nest = loft.from - from;
  const hole = [at(HOLE[0]), at(HOLE[1])] as const;
  const moon = nightPane(-34, site.point(salon.from + 90, 4, room.floor + 26), 6);
  const lights: Skylight[] = [...[20, 50, 116, 152, 188, 222].map((rel) => ({ side: 1, at: at(rel) }) as const), ...[34, 86, 128, 206].map((rel) => ({ side: -1, at: at(rel) }) as const), { side: 1, at: nest + 26 }];
  timbers(room, [hole, hatch], lights, nightPane(-34, site.point(zone.from + 160, 90, room.floor + 80), 7));
  gable(room, moon);
  for (const { side, at: where } of lights) if (side > 0) site.shine(room, moonbeam(WIDE - 0.6, 10, 16.6, new THREE.Vector3(-0.25, -0.62, 0.78), 0.8), 'right', -where, 0, 8.6);

  // The floor, with two holes: one for the land of the train, one for the laundry.
  const floor = room.place(undefined, undefined, 0, false).bench('wood');
  const planks = 20;
  for (const [a, b] of [[0, hole[0]], [hole[1], hatch[0]], [hatch[1], long]] as const) {
    for (const i of each(planks)) {
      const [x0, x1] = [mix(-HALF, HALF, i / planks) + 0.02, mix(-HALF, HALF, (i + 1) / planks) - 0.02];
      const count = Math.max(1, Math.round((b - a) / 15));
      for (const j of each(count)) {
        // Every other row of boards is shifted by half a board.
        const cut = (k: number): number => (k <= 0 ? a : k >= count ? b : mix(a, b, (k + (i % 2 ? 0.45 : 0)) / count));
        floor.quad([[x0, 0, -cut(j)], [x1, 0, -cut(j)], [x1, 0, -cut(j + 1) + 0.03], [x0, 0, -cut(j + 1) + 0.03]], nth(OAK, i * 3 + j * 2), 0.8 + 0.16 * Math.sin(i * 2.3 + j * 1.7), [i * 1.7, j * 4.1]);
      }
    }
  }
  // Behind the boards it is dark; the land of the train lies between four walls.
  const cut = room.place(undefined, undefined, 0, false).bench('wood');
  cut.quad([[-HALF, 0.02, 0.2], [HALF, 0.02, 0.2], [HALF, 0.02, -0.4], [-HALF, 0.02, -0.4]], DARK[3] as Tone);
  for (const s of [-1, 1]) {
    const x = s * (HALF - 0.1);
    cut.quad(s < 0 ? [[x, -DEEP - 2, -hole[0]], [x, -DEEP - 2, -hole[1]], [x, 0, -hole[1]], [x, 0, -hole[0]]] : [[x, -DEEP - 2, -hole[1]], [x, -DEEP - 2, -hole[0]], [x, 0, -hole[0]], [x, 0, -hole[1]]], DARK[1] as Tone, 0.8);
  }
  for (const i of each(planks)) {
    const x = mix(-HALF, HALF, (i + 0.5) / planks);
    box(cut, x, -DEEP - 2, -0.02, -hole[1] - 0.25, (HALF * 2) / planks - 0.04, 0.5, nth(DARK, i), 0.06, i);
    box(cut, x, -DEEP - 2, -0.02, -hole[0] + 0.25, (HALF * 2) / planks - 0.04, 0.5, nth(DARK, i + 1), 0.06, i);
  }
  for (const z of [-hole[0] + 0.3, -hole[1] - 0.3]) box(cut, 0, -0.5, 0.06, z, HALF * 2, 0.7, OAK[2] as Tone, 0.08);
  valley(room, at);

  // Above the library its wall goes on up to the ridge.
  const front = room.place().bench('wood');
  for (const i of each(14)) {
    const x = -12.3 + (i + 0.5) * 1.76;
    box(front, x, 13.6, roof(x) + 0.4, 0.2, 1.72, 0.5, nth(DARK, i), 0.07, i);
  }

  big(site, room, from);
  things(room, at);
  warm(site, room, nest, hatch);
  for (const [z, x, y, radius, power] of [[at(24), -4, 12, 40, 1.1], [at(58), 7, 13, 36, 0.8], [at(78), -11, 4, 34, 0.9], [at(122), 11, 4, 38, 1], [at(142), -7, 12, 38, 0.9], [at(178), 8, 14, 40, 0.9], [at(212), -6, 11, 40, 1]] as const) lantern(site, room, -z, x, y, radius, power);
  // Inside the mountain.
  const cave = room.place(undefined, [0, 7.6, -at(102)]);
  cave.burn([[-4.6, 0, 3, 0.9], [4.8, 0, -3, 0.9]]);
  site.lamp(cave.at(0, 0, 0), '#ffa850', 24, 1.1, 0.1, 3);
}

/** The big wheel stands in the middle of the way: she rides through between its two rims. */
function big(site: LodgeSite, room: Room, from: number): void {
  const { from: start } = site.span('attic');
  const [s, y, r, half] = [start + 158.4, 8.6 + PIVOT, 6.8, 3.2];
  const { root, turn } = bigWheel(r, half, 18);
  const [soon, late] = [start - 40, start + 230];
  site.loose(root, [s, 0, room.floor + y], soon, late);
  site.tick(soon, late, turn);
  const stand = room.place(undefined, [0, 0, -(s - from)]);
  const m = stand.bench('skin');
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) m.beam([x * (half + 0.9), y, 0], [x * (half + 1.6), 0, z * 5.4], 0.6, 0.6, PAINT[2] as Tone, 0.1);
    m.beam([x * (half + 1.35), 3.6, -3.7], [x * (half + 1.35), 3.6, 3.7], 0.4, 0.4, PAINT[1] as Tone, 0.08);
    stand.bench('gold').lathe([x * (half + 0.4), y, 0], [x, 0, 0], [[0, 0.7], [0.9, 0.7], [1.1, 0.4], [1.2, 0.001]], 16, BRASS[1] as Tone);
    box(m, x * (half + 1.7), 0, 0.5, 0, 1.3, 12.4, PAINT[0] as Tone, 0.12);
  }
}

/** The toys along both walls. */
function things(room: Room, at: (rel: number) => number): void {
  const put = (rel: number, x: number, turn: number, build: (bench: Bench) => void): void => build(room.place(undefined, [x, 0, -at(rel)], turn).bench);
  put(44, -15.6, 0.9, (bench) => bear(bench, 1.15, tone('#b07a44'), tone('#e0b888')));
  put(20, 15.6, -0.7, (bench) => bear(bench, 0.72, tone('#8a94b8'), tone('#ccd4e8')));
  put(49, 15.4, -0.6, dollhouse);
  put(210, -15.2, 0.6, (bench) => rocker(bench, 1.1, tone('#e8d8c0')));
  put(18, -15.4, 0.4, (bench) => {
    // An old wardrobe trunk, and skis.
    box(bench('wood'), 0, 0, 3.4, 0, 5, 3.4, OAK[2] as Tone, 0.14);
    box(bench('wood'), 0, 3.3, 4.1, 0, 5.2, 3.6, OAK[0] as Tone, 0.2);
    for (const x of [-1.7, 1.7]) box(bench('metal'), x, 0, 4.16, 0, 0.5, 3.7, IRON[1] as Tone, 0.05);
    for (const i of each(2)) bench('wood').beam([-1 + i * 0.7, 4.1, -1.4], [-1.6 + i * 0.7, 9.4, -2.6], 0.5, 0.16, PAINT[i ? 0 : 2] as Tone, 0.03);
  });
  for (const i of each(9)) put(188 + i * 3.1, 14.4 + 0.5 * Math.sin(i * 9), -1.1, (bench) => soldier(bench, 0, 0, 1.15, nth([PAINT[0], PAINT[2]] as Tone[], i)));
  for (const [i, [rel, x, k, kind]] of ([[36, -13, 1.3, 0], [26, -14.6, 1.1, 2], [61, -14.8, 1.2, 1], [60, 15, 1.3, 3], [30, 15.2, 1.1, 4], [146, 14.8, 1.4, 1], [152, -15, 1.5, 0], [165, 15.4, 1.3, 2], [172, -14.8, 1.4, 3], [198, -15.2, 1.2, 4], [224, 14.8, 1.5, 0], [232, -14.8, 1.3, 2]] as const).entries()) put(rel, x, i * 1.3, (bench) => trinket(bench, kind, 0, 0, k));
  // Boxes and suitcases where nothing else is.
  for (const [i, [rel, x]] of ([[62, -15.8], [160, -15.6], [182, -15.8], [178, 15.8], [236, 15.4], [218, 15.8]] as const).entries()) put(rel, x, 0.3 * Math.sin(i * 5), (bench) => {
    let y = 0;
    for (const k of each(2 + (i % 2))) {
      const [w, h, d] = [4.4 - k * 0.8, 1.9 - k * 0.2, 3 - k * 0.4];
      box(bench(k % 2 ? 'skin' : 'wood'), 0.3 * Math.sin(i + k * 2), y, y + h, 0, w, d, nth([OAK[2], tone('#7a3a30'), tone('#3f5a6a'), PINE[2]] as Tone[], i + k), 0.14, i + k);
      box(bench('gold'), 0.3 * Math.sin(i + k * 2), y + h * 0.4, y + h * 0.62, d / 2 + 0.03, 0.5, 0.12, BRASS[1] as Tone, 0.03);
      y += h;
    }
  });
  // In the air: stars of paper, a balloon, and a kite that never got away.
  const air = room.place();
  for (const i of each(34)) {
    const x = (i % 2 ? 1 : -1) * (2.5 + 8.5 * ((i * 0.618) % 1));
    const y = 14 + 6 * ((i * 0.381) % 1);
    const rel = 18 + i * 6.6;
    if (y + 2 > roof(x) || Math.abs(rel - 158) < 9 || Math.abs(rel - 102) < 10) continue;
    paperStar(air.bench, x, y, -at(rel), 0.5 + 0.45 * ((i * 0.27) % 1), roof(x) - y - 0.6, nth([BRASS[1], BRASS[3], CREAM[1]] as Tone[], i), i * 0.7);
  }
  const ship = room.place(undefined, [-7.4, 9.6, -at(196)]);
  balloon(ship.bench, 1);
  ship.bench('cloth').tube([[0, 10, 0], [0, roof(7.4) - 9.6, 0]], 0.06, 5, PINE[2] as Tone);
  kite(room.place(undefined, [9.6, 14.5, -at(130)], -0.5).bench, 2.6);
}

/** The chimney with a stove door, the bat's hammock and her washing, and the hatch where the laundry goes down. */
function warm(site: LodgeSite, room: Room, z: number, [open, shut]: readonly [number, number]): void {
  const { bench, burn } = room.place(undefined, [-14, 0, -(z + 24)]);
  const brick = bench('plaster');
  const clay = [tone('#b06a50'), tone('#a05a44'), tone('#c07a5c'), tone('#8f4f3c')];
  masonry(brick, -3.2, 3.2, 0, 11, 3, 6, { course: 0.9, tones: clay });
  masonry(brick, -2.6, 2.6, 11, 17.4, 2.4, 4.8, { course: 0.9, tones: clay });
  for (const s of [-1, 1]) {
    const flank = made((own) => masonry(own('plaster'), -3, 3, 0, 11, 0, 0.4, { course: 0.9, tones: clay }));
    flank.rotation.y = (s * Math.PI) / 2;
    flank.position.x = s * 3.2;
    room.place(undefined, [-14, 0, -(z + 24)]).add(flank);
  }
  box(brick, 0, 10.8, 11.5, 0, 7.2, 6.8, STONES[0] as Tone, 0.14);
  // The door of the stove: behind its bars it glows.
  box(bench('metal'), 0, 1.4, 5, 3.1, 3.6, 0.3, IRON[1] as Tone, 0.12);
  box(bench('glow'), 0, 2, 4.4, 3.2, 2.6, 0.16, tone('#d8581c'), 0.05);
  for (const i of each(6)) box(bench('metal'), -1.1 + i * 0.44, 1.9, 4.5, 3.36, 0.14, 0.14, IRON[0] as Tone, 0.03);
  site.lamp(room.place().at(-13, 3.4, -(z + 24) + 7), '#ff8a3c', 34, 1.4, 0.3, 6);
  site.lamp(room.place().at(2, 12, -(z + 28)), '#ffb464', 44, 1.1, 0.04);
  burn([[-1.9, 12.6, 2.8, 0.8], [1.9, 12.4, 2.8, 0.8]]);
  for (const [x, tall] of [[-1.9, 1], [1.9, 0.8]] as const) bench('cap|matt').lathe([x, 11.5, 2.8], [0, 1, 0], [[0, 0.17], [tall, 0.14], [tall, 0.001]], 9, CREAM[1] as Tone);
  // A hammock knitted from red wool, with a pillow and a very small blanket.
  const nest = room.place(undefined, [13.6, 0, -(z + 33)]);
  const wool = nest.bench('cloth');
  for (const i of each(11)) {
    const x = mix(-1.5, 1.5, i / 10);
    wool.tube(each(9).map((k): Point => [x * (0.25 + 0.75 * Math.sin((k / 8) * Math.PI)), 8.6 - 2.6 * Math.sin((k / 8) * Math.PI) + 0.5 * Math.abs(x / 1.5) ** 2 * Math.sin((k / 8) * Math.PI), mix(5.4, -5.4, k / 8)]), 0.15, 5, nth([RED[1], RED[3], CREAM[1]] as Tone[], Math.floor(i / 2)));
  }
  wool.ball(0, 6.4, 1.8, [0.9, 0.3, 0.6], CREAM[1] as Tone, 14, 9);
  for (const k of [-1, 1]) nest.bench('cloth').tube([[0, 8.6, k * 5.4], [0, 11, k * 7]], 0.12, 5, PINE[1] as Tone);
  // Her washing: eight very small socks.
  const line = room.place(undefined, [0, 0, -(z + 40)]);
  const rope = (x: number): number => 14.2 - 1.2 * (1 - (x / 10.5) ** 2);
  line.bench('cloth').tube(each(11).map((i): Point => [mix(-10.5, 10.5, i / 10), rope(mix(-10.5, 10.5, i / 10)), 0]), 0.05, 5, CREAM[1] as Tone);
  for (const i of each(8)) {
    const x = -7 + i * 2;
    const color = nth(PAINT, i >> 1);
    line.bench('cloth').tube([[x, rope(x), 0], [x, rope(x) - 0.8, 0], [x + 0.14, rope(x) - 1.05, 0], [x + 0.55, rope(x) - 1.1, 0]], 0.2, 7, color);
    box(line.bench('cloth'), x, rope(x) - 0.12, rope(x) + 0.05, 0, 0.46, 0.42, CREAM[1] as Tone, 0.03);
  }
  // The hatch: a frame, a warning, and the dark shaft down to the salon.
  const frame = room.place();
  const wood = frame.bench('wood');
  const w = 9.5;
  for (const s of [-1, 1]) {
    box(wood, s * w, -0.9, 0.5, -(open + shut) / 2, 0.8, shut - open + 1.6, OAK[1] as Tone, 0.12, s);
    // Beside it the floor goes on.
    for (const i of each(5)) {
      const x = s * (w + 0.4 + ((HALF - w - 0.4) * (i + 0.5)) / 5);
      wood.quad([[x - 0.93, 0, -open], [x + 0.93, 0, -open], [x + 0.93, 0, -shut], [x - 0.93, 0, -shut]], nth(OAK, i), 0.9, [i * 1.9, 0]);
    }
    for (const k of [0, 1]) wood.beam([s * w, 0, -mix(open, shut, k)], [s * w, 3.2, -mix(open, shut, k)], 0.6, 0.6, OAK[2] as Tone, 0.1);
    wood.beam([s * w, 3, -open], [s * w, 3, -shut], 0.4, 0.5, OAK[3] as Tone, 0.08);
  }
  box(wood, 0, -0.9, 0.5, -shut - 0.4, w * 2 + 0.8, 0.8, OAK[1] as Tone, 0.12, 5);
  box(wood, 0, -0.9, 0.03, -open + 0.35, w * 2 + 0.8, 0.8, OAK[3] as Tone, 0.1, 6);
}
