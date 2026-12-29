import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Mesher, Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { type Bench, block, circle, CLOTH, GOLD, plate, sag } from '../../scenes/town-kit';
import { PLANK } from '../market';
import { tone } from '../shapes';
import { paving } from './roofs-houses';
import { bricks, capstone, CLAYS, pantiles, PATINA, SANDSTONE, shaft, Wall } from './roofs-kit';
import { made } from './square-stalls';
import { TILES } from './roofs-terrace';
import { storkNest } from './roofs-things';

/** What stands on the terraces beside those who get a letter. All of it looks to +Z, towards the one who comes. */

const IRON = new THREE.Color('#4c4a58');
const BRASS = tones('#d9a23c', '#f0c468', '#a87a2c');
const OAK = tones('#8a5e40', '#a5764e', '#6e4a34');
const SLATE = new THREE.Color('#2c3a40');
const CHALK = new THREE.Color('#f2f0e6');
const PAPER = tones('#f6ecd4', '#eadcbc');
const CREAM = new THREE.Color('#efdfc2');

/** A line of chalk or ink on a board at the depth `z`. */
const stroke = (m: Mesher, points: readonly (readonly [number, number])[], z: number, color: Tone, thick = 0.035): void => m.tube(points.map(([x, y]): Point => [x, y, z]), thick, 4, color);

/** A blackboard on its frame; `draw` puts something on it: x -1 to 1, y 0 to 1. */
function blackboard(bench: Bench, x: number, z: number, wide: number, draw: (line: (points: readonly (readonly [number, number])[]) => void) => void): void {
  const wood = bench('wood');
  const [y0, high] = [1.3, wide * 0.62];
  block(wood, x, y0 - 0.14, z, wide + 0.4, high + 0.3, 0.16, OAK[1] as Tone, 0.05);
  plate(bench('plaster'), [[x - wide / 2, y0], [x + wide / 2, y0], [x + wide / 2, y0 + high], [x - wide / 2, y0 + high]], z + 0.1, 0.04, SLATE);
  for (const s of [-1, 1]) {
    wood.beam([x + s * wide * 0.42, 0, z + 0.5], [x + s * wide * 0.42, y0 + high * 0.8, z - 0.1], 0.14, 0.14, OAK[0] as Tone, 0.03);
    wood.beam([x + s * wide * 0.42, 0, z - 0.8], [x + s * wide * 0.42, y0 + high * 0.8, z - 0.1], 0.14, 0.14, OAK[0] as Tone, 0.03);
  }
  // A line that comes back to its beginning is closed.
  draw((points) => stroke(bench('cloth'), points.map(([u, v]) => [x + (u * wide) / 2, y0 + v * high] as const), z + 0.13, CHALK));
}

const loop = (x: number, y: number, r: number): [number, number][] => [...circle(x, y, r, 11), [x + r, y] as const].map(([a, b]) => [a, b]);

/** A lit candle in its holder. */
function candle(bench: Bench, x: number, y: number, z: number, high = 0.4): void {
  bench('metal').lathe([x, y, z], [0, 1, 0], [[0, 0.2], [0.04, 0.2], [0.05, 0.08], [0.1, 0.1]], 10, BRASS[0] as Tone);
  bench('cloth').lathe([x, y + 0.08, z], [0, 1, 0], [[0, 0.08], [high, 0.075], [high + 0.01, 0.001]], 8, CHALK);
  bench('glow').lathe([x, y + high + 0.1, z], [0, 1, 0], [[0, 0.02], [0.08, 0.06], [0.24, 0.001]], 6, tone('#ffc05a'));
}

const book = (m: Mesher, x: number, y: number, z: number, seed: number, wide = 0.9, high = 0.2): void => {
  block(m, x, y, z, wide, high, wide * 0.72, CLOTH[(seed * 3) % 8] as Tone, 0.03);
  block(m, x + 0.03, y + 0.03, z + 0.02, wide - 0.02, high - 0.06, wide * 0.7, PAPER[0] as Tone, 0.01);
};

/** The skylight through which she comes out of the branch office, wide open and full of light. */
export const skylight = (): THREE.Group =>
  made((bench) => {
    const m = bench('plaster');
    const wood = bench('wood');
    const glass = bench('window');
    capstone(m, 0, 0.5, 0, 2.3, 1.8, 0.6, SANDSTONE[2] as Tone);
    glass.quad([[-1.7, 0.53, 1.2], [1.7, 0.53, 1.2], [1.7, 0.53, -1.2], [-1.7, 0.53, -1.2]], tone('#ffb04a'), 1);
    for (const x of [-1.85, 1.85]) wood.beam([x, 0.6, 1.4], [x, 0.6, -1.4], 0.3, 0.3, OAK[1] as Tone, 0.05);
    for (const z of [-1.35, 1.35]) wood.beam([-2, 0.6, z], [2, 0.6, z], 0.3, 0.3, OAK[1] as Tone, 0.05);
    // The lid leans back; one sees the light in its panes.
    const lid = (u: number, v: number, o = 0): Point => [u, 0.7 + v * 2.5 + o * 0.3, -1.5 - v * 0.9 + o];
    glass.quad([lid(-1.7, 0.06), lid(1.7, 0.06), lid(1.7, 1), lid(-1.7, 1)], tone('#d88a3a'), 0.7);
    for (const u of [-1.8, 0, 1.8]) wood.beam(lid(u, 0), lid(u, 1.04), 0.24, 0.16, OAK[1] as Tone, 0.03);
    for (const v of [0.03, 0.52, 1.02]) wood.beam(lid(-1.9, v), lid(1.9, v), 0.2, 0.18, OAK[0] as Tone, 0.03);
    // The upper end of a ladder.
    for (const s of [-0.5, 0.5]) wood.beam([s, 0.2, 0.7], [s, 1.7, 0.2], 0.14, 0.14, PLANK[1] as Tone, 0.03);
    for (const y of [0.7, 1.2]) wood.tube([[-0.5, y, 0.7 - (y - 0.2) * 0.33], [0.5, y, 0.7 - (y - 0.2) * 0.33]], 0.07, 6, PLANK[3] as Tone);
  });

/** Ladder, brushes, ropes and a bucket of the chimney sweep beside a chimney he has just cleaned. */
export const sweepGear = (): THREE.Group =>
  made((bench) => {
    const random = new Random('sweep');
    const m = bench('plaster');
    const wood = bench('wood');
    const cloth = bench('cloth');
    capstone(m, 0, 5.4, -1.6, 1.7, 1.5, 0.4, SANDSTONE[1] as Tone);
    const pile = new THREE.Vector3(0, 0, -1.6);
    for (let i = 0; i < 8; i++) for (const [out, half, off] of [[[0, 0, 1], 1.4, 1.2], [[1, 0, 0], 1.2, 1.4], [[-1, 0, 0], 1.2, 1.4]] as const) {
      const wall = new Wall([pile.x + out[0] * off, 0, pile.z + out[2] * off], out);
      for (let u = -half; u < half - 0.1; u += half) wall.slab(m, u + 0.02, u + half - 0.02, i * 0.62 + 0.02, i * 0.62 + 0.6, 0.08, CLAYS[(i + Math.round(u * 2)) & 1 ? 0 : 2]?.[random.int(0, 5)] as Tone);
    }
    for (const x of [-0.6, 0.6]) m.lathe([x, 5.4, -1.6], [0, 1, 0], [[0, 0.42], [0.9, 0.36], [0.92, 0.44], [1.1, 0.44], [1.1, 0.3], [0.7, 0.001]], 12, CLAYS[2]?.[2] as Tone);
    // The ladder leans at it.
    const rung = (t: number, x: number): Point => [1.1 + x, t * 6.4, 1.2 - t * 1.7];
    for (const x of [-0.42, 0.42]) wood.beam(rung(0, x), rung(1, x * 0.86), 0.16, 0.16, PLANK[1] as Tone, 0.03);
    for (let i = 1; i < 11; i++) wood.tube([rung(i / 11, -0.42), rung(i / 11, 0.42)], 0.07, 6, PLANK[3] as Tone);
    // Round brushes on rods, a coil of rope with its iron ball, a bucket of soot.
    for (const [x, a] of [[-1.7, 0.12], [-2.1, -0.1]] as const) {
      wood.tube([[x, 0, 0.6], [x + a * 3, 3.4, 0]], 0.06, 6, PLANK[2] as Tone);
      for (let i = 0; i < 22; i++) { const q = i * 2.4; cloth.tube([[x + a * 3, 3.4, 0], [x + a * 3 + Math.cos(q) * 0.72, 3.4 + Math.sin(q) * 0.72, 0.1 * Math.sin(i)]], 0.03, 3, tone('#2e2a34')); }
    }
    for (let i = 0; i < 4; i++) cloth.tube(circle(-1.2, 0.12 + i * 0.13, 0.62 - i * 0.03, 16, 0).map(([x, , z], k): Point => [x, 0.1 + i * 0.13, 1.5 + (circle(0, 0, 0.62, 16)[k] as Point)[1] + z]), 0.075, 5, tone('#c8a878'), { closed: true });
    bench('metal').ball(-0.3, 0.26, 1.9, 0.26, IRON, 12, 8);
    bench('metal').lathe([2.2, 0, 1.3], [0, 1, 0], [[0, 0.42], [0.8, 0.56], [0.86, 0.6], [0.82, 0.5], [0.6, 0.001]], 14, tone('#6a7480'));
    cloth.ball(2.2, 0.62, 1.3, [0.48, 0.22, 0.48], tone('#26222c'), 12, 6);
  });

/** A tall chimney with the nest of the stork. */
export function nestChimney(): THREE.Group {
  const root = made((bench) => {
    const m = bench('plaster');
    capstone(m, 0, 6, 0, 1.9, 1.9, 0.5, SANDSTONE[2] as Tone);
    const low = bricks(m, 1.55, 1.55, 5.5, 8, new Random('nest chimney'));
    capstone(m, 0, low + 0.1, 0, 1.9, 1.9, 0.4, SANDSTONE[0] as Tone);
    shaft(m, 1.7, 1.7, low - 0.2, 0, tone('#e2c49a'));
  });
  const nest = storkNest();
  nest.position.y = 6.9;
  root.add(nest);
  return root;
}

/** The school of the mice: a blackboard with sums and little benches. */
export const mouseSchool = (): THREE.Group =>
  made((bench) => {
    const wood = bench('wood');
    blackboard(bench, 0, -1.6, 3.4, (line) => {
      line([[-0.8, 0.8], [-0.6, 0.85], [-0.55, 0.7], [-0.8, 0.5], [-0.52, 0.5]]);
      line([[-0.36, 0.66], [-0.14, 0.66]]);
      line([[-0.25, 0.8], [-0.25, 0.52]]);
      line([[0.02, 0.8], [0.24, 0.85], [0.28, 0.7], [0.02, 0.5], [0.3, 0.5]]);
      line([[0.42, 0.72], [0.62, 0.72]]);
      line([[0.42, 0.6], [0.62, 0.6]]);
      // A piece of cheese.
      line([[-0.4, 0.14], [0.36, 0.14], [0.36, 0.34], [-0.4, 0.14]]);
      line(loop(0.16, 0.2, 0.05));
      line([[0.74, 0.5], [0.84, 0.86], [0.9, 0.5]]);
    });
    for (const [x, z] of [[-1.1, 0.6], [1.1, 0.6], [-1.1, 1.9], [1.1, 1.9]] as const) {
      block(wood, x, 0.34, z, 1.4, 0.1, 0.5, PLANK[1] as Tone, 0.03);
      block(wood, x, 0.2, z + 0.5, 1.4, 0.08, 0.26, PLANK[3] as Tone, 0.02);
      for (const s of [-0.6, 0.6]) block(wood, x + s, 0, z + 0.1, 0.1, 0.36, 0.6, OAK[1] as Tone, 0.02);
      book(bench('cloth'), x + 0.2, 0.44, z, Math.round(x * 3 + z * 2) & 7, 0.4, 0.07);
    }
    candle(bench, 2.1, 0, -1.2, 1);
    candle(bench, -2.2, 0, -1.2, 0.8);
  });

/** Where the bandmaster practises: a stand with notes, drum, tuba, and a door full of light. */
export const bandCorner = (): THREE.Group =>
  made((bench) => {
    const gold = bench('gold');
    const metal = bench('metal');
    const cloth = bench('cloth');
    // The house he comes out of.
    const m = bench('plaster');
    shaft(m, 3.4, 1.4, 6, 0, tone('#e2c49a'), 0, -3);
    const front = new Wall([0, 0, -1.6], [0, 0, 1]);
    front.window(bench, 0, 0.2, 3, 4, { lit: true, seed: 1, round: true });
    for (const s of [-1, 1]) front.slab(m, s * 3.4 - 0.4, s * 3.4 + 0.4, 0, 6, 0.24, SANDSTONE[2] as Tone);
    pantiles(m, { from: [-3.9, 8, -3], along: [1, 0, 0], down: [0, -0.7, 0.714], long: 7.8, deep: 3.4, clay: CLAYS[0] as readonly Tone[], random: new Random('band'), moss: 0.5 });
    for (const s of [-1, 1]) cloth.quad([[s * 1.4 - 0.3, 0.3, -1.4], [s * 1.4 + 0.3, 0.3, -1.4], [s * 1.2 + 0.2, 4, -1.4], [s * 1.2 - 0.2, 4, -1.4]], CLOTH[0] as Tone, 0.9);
    // The stand.
    metal.tube([[-1.4, 0, 1.4], [-1.4, 2.4, 1.2]], 0.05, 6, IRON);
    for (let i = 0; i < 3; i++) metal.tube([[-1.4, 0.6, 1.36], [-1.4 + Math.cos(i * 2.1) * 0.6, 0, 1.36 + Math.sin(i * 2.1) * 0.6]], 0.04, 5, IRON);
    cloth.quad([[-2.1, 2.1, 1.5], [-0.7, 2.1, 1.5], [-0.7, 3, 1.1], [-2.1, 3, 1.1]], PAPER[0] as Tone, 1);
    for (let i = 0; i < 4; i++) cloth.beam([-2, 2.28 + i * 0.17, 1.44 - i * 0.075], [-0.8, 2.28 + i * 0.17, 1.44 - i * 0.075], 0.03, 0.02, IRON, 0.005);
    // Drum and tuba.
    cloth.lathe([2.2, 1.35, 0.9], [0, 0, 1], [[-0.5, 1.2], [-0.48, 1.32], [-0.36, 1.32], [-0.34, 1.24], [0.34, 1.24], [0.36, 1.32], [0.48, 1.32], [0.5, 1.2]], 26, (_t, i) => (i === 3 || i === 4 ? tone('#c8303a') : tone('#f0c04a')));
    cloth.lathe([2.2, 1.35, 0.9], [0, 0, 1], [[0.49, 1.22], [0.5, 0.001]], 26, PAPER[0] as Tone);
    for (const z of [0.5, 1.3]) block(bench('wood'), 2.2, 0, z, 1.6, 0.26, 0.16, OAK[0] as Tone, 0.03);
    gold.lathe([-3, 1.7, 0.2], [0.1, 1, 0.24], [[0, 0.2], [0.8, 0.28], [1.4, 0.5], [1.8, 0.95], [1.9, 1.02], [1.8, 0.9], [1, 0.24]], 20, BRASS[1] as Tone);
    gold.tube(Array.from({ length: 20 }, (_, i): Point => { const a = (i / 19) * Math.PI * 2.2 - 1.2; return [-3 + Math.cos(a) * 0.72, 1.1 + Math.sin(a) * 0.86, 0.24]; }), (t) => 0.21 - 0.12 * t, 9, BRASS[1] as Tone);
    for (let i = 0; i < 3; i++) gold.lathe([-2.7 + i * 0.2, 1.1, 0.5], [0, 0.4, 1], [[-0.2, 0.09], [0.3, 0.09], [0.31, 0.12], [0.36, 0.001]], 8, BRASS[0] as Tone);
  });

/** The telescope of the astronomer on its stand, and a globe of the stars. */
export const observatory = (): THREE.Group =>
  made((bench) => {
    const gold = bench('gold');
    const wood = bench('wood');
    const pivot: Point = [0, 3.6, 0];
    const dir = new THREE.Vector3(0.36, 0.72, -0.6).normalize();
    const along = (t: number): Point => [pivot[0] + dir.x * t, pivot[1] + dir.y * t, pivot[2] + dir.z * t];
    gold.lathe(along(-2.6), dir.toArray(), [[-0.3, 0.001], [-0.3, 0.2], [0, 0.22], [0.02, 0.3], [0.8, 0.3], [0.82, 0.42], [2, 0.42], [2.02, 0.56], [5.4, 0.56], [5.42, 0.7], [5.9, 0.7], [5.91, 0.6], [5.6, 0.001]], 22, (_t, i) => (i > 7 && i < 10 ? tone('#2f4a86') : (BRASS[i % 2] as Tone)));
    for (let i = 0; i < 3; i++) {
      const a = i * 2.09 + 0.5;
      wood.beam([0, 3.3, 0], [Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9], 0.26, 0.26, OAK[1] as Tone, 0.05);
      wood.beam([Math.cos(a) * 0.95, 1.6, Math.sin(a) * 0.95], [Math.cos(a + 2.09) * 0.95, 1.6, Math.sin(a + 2.09) * 0.95], 0.1, 0.1, OAK[2] as Tone, 0.02);
    }
    gold.ball(...pivot, 0.62, BRASS[0] as Tone, 16, 10);
    // The globe: rings around a dark blue ball with stars.
    const [gx, gy] = [-3.4, 1.7];
    bench('skin').ball(gx, gy, 0.6, 0.86, tone('#22357a'), 20, 13);
    const random = new Random('stars');
    for (let i = 0; i < 26; i++) { const [a, h] = [random.range(0, 6.28), random.range(-0.9, 0.9)]; const r = Math.sqrt(1 - h * h) * 0.88; bench('glow').ball(gx + Math.cos(a) * r, gy + h * 0.88, 0.6 + Math.sin(a) * r, 0.03, tone('#ffe6a0'), 5, 3); }
    gold.tube(circle(gx, gy, 1.1, 28, 0.6), 0.055, 5, BRASS[1] as Tone, { closed: true });
    gold.tube(circle(gx, 0, 1.1, 28, 0).map(([x, y]): Point => [x, gy + y * 0.3, 0.6 + y * 0.95]), 0.055, 5, BRASS[1] as Tone, { closed: true });
    wood.lathe([gx, 0, 0.6], [0, 1, 0], [[0, 0.7], [0.12, 0.7], [0.2, 0.3], [0.5, 0.16], [0.62, 0.3]], 14, OAK[0] as Tone);
    // Maps of the sky on a table, and a lamp.
    block(wood, 3, 1.3, 0.6, 2.6, 0.14, 1.6, OAK[1] as Tone, 0.04);
    for (const [x, z] of [[1.9, 0], [4.1, 0], [1.9, 1.2], [4.1, 1.2]] as const) block(wood, x, 0, z, 0.16, 1.3, 0.16, OAK[0] as Tone, 0.03);
    bench('cloth').quad([[2, 1.46, 1.2], [3.8, 1.46, 1.3], [3.7, 1.46, 0.1], [2.1, 1.46, 0.1]], tone('#2c448c'), 1);
    for (const [x, z] of [[2.4, 0.9], [2.8, 0.6], [3.1, 0.8], [3.4, 0.4]] as const) bench('cloth').ball(x, 1.48, z, [0.06, 0.02, 0.06], CHALK, 6, 3);
    for (let i = 0; i < 3; i++) bench('cloth').tube([[3.5 + i * 0.14, 1.56 + (i % 2) * 0.14, 1.2], [4.2 + i * 0.1, 1.56 + (i % 2) * 0.14, 0.2]], 0.09, 7, PAPER[i % 2] as Tone);
    candle(bench, 4, 1.44, 1, 0.5);
  });

/** The desk of the professor with books and an hourglass, and what he teaches today on the blackboard. */
export const examDesk = (): THREE.Group =>
  made((bench) => {
    const wood = bench('wood');
    const cloth = bench('cloth');
    blackboard(bench, 0, -2, 4.6, (line) => {
      line([[-0.9, 0.86], [-0.76, 0.6], [-0.62, 0.86]]);
      line([[-0.5, 0.6], [-0.5, 0.86], [-0.34, 0.86], [-0.32, 0.74], [-0.5, 0.72], [-0.3, 0.6]]);
      // A tree of words, with an owl on it.
      line([[0.3, 0.08], [0.32, 0.5], [0.12, 0.76]]);
      line([[0.32, 0.4], [0.56, 0.7]]);
      line([[0.31, 0.3], [0.08, 0.46]]);
      for (const [x, y] of [[0.1, 0.8], [0.58, 0.75], [0.04, 0.5], [0.34, 0.9]] as const) line(loop(x, y, 0.07));
      line([[-0.86, 0.4], [-0.2, 0.4]]);
      line([[-0.86, 0.26], [-0.3, 0.26]]);
      line([[-0.86, 0.12], [-0.44, 0.12]]);
    });
    block(wood, 0, 1.24, 0.8, 4, 0.18, 1.6, OAK[1] as Tone, 0.05);
    for (const s of [-1.6, 1.6]) block(wood, s, 0, 0.8, 0.7, 1.26, 1.3, OAK[0] as Tone, 0.06);
    let y = 1.42;
    for (let i = 0; i < 6; i++) { book(cloth, -1.3 + 0.08 * (i % 3), y, 0.7, i, 1.1 - i * 0.07, 0.22); y += 0.22; }
    book(cloth, 0.1, 1.42, 1, 4, 1.2, 0.12);
    cloth.quad([[-0.4, 1.57, 1.36], [0.1, 1.6, 1.36], [0.1, 1.6, 0.62], [-0.4, 1.57, 0.62]], PAPER[0] as Tone, 1);
    cloth.quad([[0.1, 1.6, 1.36], [0.6, 1.57, 1.36], [0.6, 1.57, 0.62], [0.1, 1.6, 0.62]], PAPER[0] as Tone, 0.94);
    candle(bench, 1.6, 1.42, 1.1, 0.6);
    for (const h of [0, 0.86]) wood.lathe([1.1, 1.42 + h, 0.5], [0, 1, 0], [[0, 0.24], [0.08, 0.24], [0.09, 0.001]], 10, OAK[2] as Tone);
    bench('cap').lathe([1.1, 1.5, 0.5], [0, 1, 0], [[0, 0.2], [0.3, 0.16], [0.38, 0.03], [0.46, 0.16], [0.78, 0.2]], 12, tone('#ffe2a0'));
    // More books on the floor.
    for (let i = 0; i < 5; i++) book(cloth, 2.9 + 0.1 * (i % 2), i * 0.26, 0.4, i + 3, 1.3 - i * 0.08, 0.26);
  });

/** A little turret with three bells and cobwebs, in which Grandmother Echo hangs by day. */
export const bellTurret = (): THREE.Group =>
  made((bench) => {
    const wood = bench('wood');
    const m = bench('plaster');
    capstone(m, 0, 0.5, 0, 2.6, 2.6, 0.5, SANDSTONE[2] as Tone);
    for (const x of [-2, 2]) for (const z of [-2, 2]) {
      wood.beam([x, 0.4, z], [x, 6, z], 0.5, 0.5, OAK[0] as Tone, 0.08);
      wood.beam([x, 4.6, z], [x * 0.4, 5.9, z], 0.26, 0.26, OAK[1] as Tone, 0.04);
    }
    for (const z of [-2, 0, 2]) wood.beam([-2.3, 6, z], [2.3, 6, z], 0.44, 0.44, OAK[1] as Tone, 0.06);
    for (const s of [-1, 1]) {
      pantiles(m, { from: [-2.9, 8.9, 0], along: [1, 0, 0], down: [0, -0.66, s * 0.75], long: 5.8, deep: 4.2, clay: CLAYS[0] as readonly Tone[], random: new Random(`turret${s}`), moss: 0.6 });
      for (const x of [-2.6, 2.6]) m.quad(x * s > 0 ? [[x, 6.1, 0], [x, 6.1, s * 2.8], [x, 8.8, 0], [x, 8.8, 0]] : [[x, 6.1, s * 2.8], [x, 6.1, 0], [x, 8.8, 0], [x, 8.8, 0]], tone('#d8c0a0'), 0.9);
    }
    bench('metal').tube([[0, 8.8, 0], [0, 10.6, 0]], 0.08, 6, IRON);
    bench('gold').ball(0, 10.7, 0, 0.26, GOLD[1] as Tone, 12, 8);
    for (const [x, r] of [[-1.2, 0.62], [0, 0.8], [1.2, 0.5]] as const) {
      bench('gold').lathe([x, 5.6, 0], [0, -1, 0], [[0, 0.05], [0.06, r * 0.4], [r * 0.5, r * 0.56], [r * 1.2, r * 0.72], [r * 1.6, r], [r * 1.64, r * 0.92], [r * 1.2, r * 0.6]], 18, BRASS[1] as Tone);
      bench('metal').ball(x, 5.6 - r * 1.7, 0, r * 0.22, IRON, 8, 6);
      bench('cloth').tube([[x, 5.6 - r * 1.8, 0], [x + 0.1, 1.4, 0.2]], 0.04, 4, tone('#d8bd86'));
    }
    // Cobwebs in two corners.
    const web = bench('cloth');
    for (const s of [-1, 1]) for (let i = 1; i <= 4; i++) {
      const t = i * 0.36;
      web.tube([[s * 1.76, 5.7 - t, 1.98], [s * (1.76 - t * 0.6), 5.7 - t * 0.6, 1.98], [s * (1.76 - t), 5.7, 1.98]], 0.012, 3, CHALK);
    }
  });

/** An angel of stone with a trumpet: they stand on the gallery of the tower. */
export const angel = (): THREE.Group =>
  made((bench) => {
    const m = bench('plaster');
    const pale = tones('#e6dac4', '#d8ccb6', '#f0e6d2');
    capstone(m, 0, 1.4, 0, 0.9, 0.9, 0.3, SANDSTONE[2] as Tone);
    block(m, 0, 0, 0, 1.5, 1.12, 1.5, SANDSTONE[0] as Tone, 0.1);
    m.lathe([0, 1.4, 0], [0, 1, 0], [[0, 0.82], [0.4, 0.74], [1.3, 0.52], [1.9, 0.42], [2.4, 0.5], [2.7, 0.3], [2.8, 0.14], [2.9, 0.13]], 20, pale[0] as Tone, (t, a) => 1 + (t < 0.7 ? 0.09 * Math.sin(a * 9) : 0));
    m.ball(0, 4.6, 0.04, 0.34, pale[2] as Tone, 14, 10);
    m.ball(0, 4.7, -0.05, [0.38, 0.34, 0.36], pale[1] as Tone, 12, 8);
    for (const s of [-1, 1]) {
      m.tube([[s * 0.4, 3.9, 0], [s * 0.66, 3.6, 0.44], [s * 0.2, 4.1, 0.9]], 0.13, 7, pale[0] as Tone);
      // Wings of three rows of feathers.
      for (let i = 0; i < 6; i++) {
        const a = 0.5 + i * 0.26;
        const long = 2.1 - i * 0.16;
        for (const [q, w, z] of [[1, 0.42, -0.5], [0.62, 0.38, -0.4]] as const) m.beam([s * 0.26, 3.7, z + 0.1], [s * (0.36 + Math.sin(a) * long * q), 3.7 + Math.cos(a) * long * q, z], w, 0.12, pale[(i + (q < 1 ? 1 : 0)) % 3] as Tone, 0.05);
      }
    }
    bench('gold').lathe([0.02, 4.36, 0.42], [0.1, 0.3, 1], [[0, 0.06], [1.1, 0.09], [1.6, 0.2], [1.9, 0.44], [1.92, 0.4], [1.5, 0.1]], 14, GOLD[1] as Tone);
  });

/** The post under the roof: a gable with a door full of light, wind sock, letter box and garlands. `below`: the street. */
export const postGable = (below: number): THREE.Group =>
  made((bench) => {
    const m = bench('plaster');
    const wood = bench('wood');
    const gold = bench('gold');
    const cloth = bench('cloth');
    const wall = new Wall([0, 0, 0], [0, 0, 1]);
    const [half, eaves, top] = [7.4, 5.4, 13.4];
    const blue = tone('#24407e');
    wall.face(m, [[-half, 0], [half, 0], [half, eaves], [0, top], [-half, eaves]], tone('#cfae7c'), (v) => 0.8 + 0.02 * v);
    // The house below it, and the rest of the terrace.
    shaft(m, 12.6, 11, -0.1, below, tone('#c8a87c'), 0, -4.6);
    capstone(m, 0, 0, 3.4, 12.7, 3.2, 0.5, SANDSTONE[2] as Tone);
    paving(bench, 12.3, 3, new Random('post floor'), TILES, 3.4);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) new Wall([s * 12.6, 0, -4.6], [s, 0, 0]).window(bench, -8 + i * 4, -5, 1.6, 2.4, { lit: i % 3 !== 1, seed: i });
    for (const s of [-1, 1]) {
      const long = Math.hypot(half + 0.9, top - eaves + 1);
      const dir: Point = [(s * (half + 0.9)) / long, -(top - eaves + 1) / long, 0];
      pantiles(m, { from: [0, top + 0.5, 1.3], along: [0, 0, -1], down: dir, long: 16, deep: long + 0.8, clay: CLAYS[0] as readonly Tone[], random: new Random(`post${s}`), moss: 0.45 });
      wood.beam([0, top + 0.16, 1.2], [dir[0] * long, top + 0.16 + dir[1] * long, 1.2], 0.6, 0.3, blue, 0.06);
      m.tube([[s * (half + 1.3), eaves - 0.9, 1.2], [s * (half + 1.3), eaves - 1, -14]], 0.2, 6, PATINA[0] as Tone);
      wall.slab(m, s * half - 0.45, s * half + 0.45, 0, eaves - 0.3, 0.26, SANDSTONE[2] as Tone);
      wall.window(bench, s * 4.7, 1.5, 2, 2.6, { lit: true, seed: s + 2, shutters: blue });
      // Lamps beside the door.
      bench('metal').tube([[s * 2.5, 4.2, 0.1], [s * 2.5, 4.5, 0.9]], 0.07, 6, IRON);
      bench('glow').lathe([s * 2.5, 3.7, 0.9], [0, 1, 0], [[0, 0.16], [0.6, 0.3], [0.62, 0.001]], 8, tone('#ffbe62'));
      bench('metal').lathe([s * 2.5, 4.28, 0.9], [0, 1, 0], [[0, 0.42], [0.24, 0.14], [0.34, 0.04]], 8, IRON);
    }
    // A round-headed door, a little open, with the light of the office behind it.
    const arch = (r: number, h: number): [number, number][] => [[-r, 0], [r, 0], ...Array.from({ length: 13 }, (_, i): [number, number] => [Math.cos((i / 12) * Math.PI) * r, h + Math.sin((i / 12) * Math.PI) * r])];
    wall.face(m, arch(2.1, 2.7), SANDSTONE[2] as Tone, () => 1, 0.05);
    wall.face(bench('window'), arch(1.7, 2.7), tone('#ffb24a'), (v) => 1.1 - 0.1 * v, 0.1);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const u = 1.7 - (i + 0.5) * 0.4;
      const h = 2.7 + Math.sqrt(Math.max(0, 1.7 ** 2 - u * u));
      const open = s > 0 ? 0.5 : 0.9;
      const at = (q: number, y: number): Point => [s * (1.75 - q * Math.cos(open)), y, 0.16 + q * Math.sin(open)];
      wood.beam([...at(0.2 + i * 0.4, 0.06)] as Point, [...at(0.2 + i * 0.4, h)] as Point, 0.4 * Math.cos(open) + 0.04, 0.4 * Math.sin(open) + 0.1, tone(i % 2 ? '#e2701e' : '#ea8030'), 0.03, i);
    }
    for (let i = 0; i < 2; i++) block(m, 0, i * 0.24 - 0.02, 1.4 - i * 0.5, 5 - i * 0.6, 0.26, 1.6, SANDSTONE[1 + i] as Tone, 0.07);
    // The sign: an envelope with wings.
    const [y, z] = [8.2, 0.24];
    plate(cloth, [[-1.35, y - 0.9], [1.35, y - 0.9], [1.35, y + 0.9], [-1.35, y + 0.9]], z, 0.2, PAPER[0] as Tone);
    cloth.tube([[-1.3, y + 0.86, z + 0.03], [0, y - 0.14, z + 0.05], [1.3, y + 0.86, z + 0.03]], 0.06, 5, blue);
    cloth.ball(0, y - 0.12, z + 0.06, [0.24, 0.24, 0.07], tone('#c8303a'), 12, 6);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) gold.tube([[s * 1.4, y + 0.3 - i * 0.24, z], [s * (2.4 - i * 0.12), y + 0.86 - i * 0.32, z + 0.05], [s * (3.5 - i * 0.42), y + 0.9 - i * 0.42, z]], (t) => 0.17 * (1 - 0.55 * t), 7, GOLD[i % 2] as Tone);
    // A wind sock, a letter box, garlands of lights.
    bench('metal').tube([[half + 2, 0, 1], [half + 2, 7, 1]], 0.09, 6, IRON);
    for (let i = 0; i < 5; i++) cloth.lathe([half + 2.2 + i * 0.6, 6.7 - i * 0.12, 1], [1, -0.2, 0], [[0, 0.44 - i * 0.05], [0.6, 0.39 - i * 0.05]], 12, i % 2 ? CREAM : tone('#e2701e'));
    block(bench('metal'), -half - 1.4, 1, 1.4, 1.2, 1.6, 0.9, tone('#f4b52c'), 0.16);
    block(bench('metal'), -half - 1.4, 0, 1.4, 0.24, 1, 0.24, IRON, 0.03);
    block(bench('metal'), -half - 1.4, 2.2, 1.9, 0.8, 0.12, 0.08, tone('#2a2420'), 0.02);
    for (const s of [-1, 1]) {
      const line = sag([0, top + 1.2, 1.6], [s * 12, 3.6, 7], 1.6, 12);
      cloth.tube(line, 0.04, 4, IRON);
      line.forEach(([px, py, pz], i) => {
        if (i > 0) bench('glow').ball(px, py - 0.24, pz, 0.2, [tone('#ffb04a'), tone('#ff7a5a'), tone('#ffd87a'), tone('#ff9ab0')][i % 4] as Tone, 8, 6);
      });
    }
  });

/** Rings in the pavement: here she shall land. Its origin is the middle, level with the floor. */
export const landingMark = (r: number): THREE.Group =>
  made((bench) => {
    const m = bench('plaster');
    const rings = [1, 0.8, 0.58, 0.34, 0.16, 0.001];
    for (const [i, color] of ['#c8453a', '#efe2c6', '#2f55a4', '#efe2c6', '#e8a62c'].entries()) m.lathe([0, 0.05, 0], [0, 1, 0], [[0, r * (rings[i] as number)], [0.0005, r * (rings[i + 1] as number)]], 36, tone(color));
  });
