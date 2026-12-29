import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Land, Solid } from '../../../round/land';
import type { Assets } from '../../assets';
import type { Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { type Bench, block, forge } from '../../scenes/town-kit';
import { windowBox } from '../market';
import type { PieceKit, PieceMaker } from '../pieces';
import { ivy, part, type Sprout, tone } from '../shapes';
import { bricks, capstone, CLAYS, pantiles, PATINA, ridgeTiles, SANDSTONE, shaft, Wall } from './roofs-kit';
import { made } from './square-stalls';

/** The houses under her feet: ridges and slopes with tiles, low roofs between them, chimneys, towers with a terrace. */

const STEEP = 0.6;
const LEAN = Math.atan(STEEP);
const [COS, SIN] = [Math.cos(LEAN), Math.sin(LEAN)];
/** So far the tiles reach over the wall, and over what one can stand on. */
const OVER = 0.4;
const WALLS = tones('#e2b478', '#d08a6e', '#9db8a8', '#b4accc', '#e8d2a8', '#96aed0', '#dda07a');
const SHUTTERS = tones('#4f7a62', '#5a6a92', '#8a4a3a', '#4a6a6a');
const CREAM = new THREE.Color('#efdfc2');
const DARK = new THREE.Color('#2c2430');
const LEAD = new THREE.Color('#5a6672');
const LEAVES = tones('#4e7638', '#5e8840', '#40642f', '#6e8e44', '#8f7a3a');

// ---------------------------------------------------------------------------------------- plants

/** Ivy for a wall that looks to +Z: it hangs down from y = 0. */
export function ivyWall(assets: Assets, kind: number): string {
  const [half, tall] = ([[1.5, 9], [2.6, 6.5], [1, 5]] as const)[kind % 3] as readonly [number, number];
  const name = `roofs ivy ${kind % 3}`;
  if (assets.has(name)) return name;
  const random = new Random(name);
  const leaves: Sprout[] = [];
  for (let i = 0; i < half * tall * 17; i++) {
    const down = random.next() ** 1.25;
    const x = (random.next() + random.next() - 1) * half * (1.15 - down * 0.65) + Math.sin(down * 7 + kind) * 0.4;
    leaves.push({ at: [x, -down * tall, random.range(0.06, 0.4)], out: [0, 0.12, 1], size: random.range(0.3, 0.56), color: random.pick(LEAVES) });
  }
  const root = new THREE.Group();
  root.add(part(ivy(leaves, random), 'cloth'));
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.userData.own = false;
    (node.geometry as THREE.BufferGeometry).userData.shared = true;
  });
  assets.register(name, root);
  return name;
}

/** A tuft that grows between tiles. */
export const tuft = (assets: Assets, kind: number): string =>
  forge(assets, `roofs tuft ${kind % 2}`, (bench) => {
    const random = new Random(`tuft${kind % 2}`);
    const m = bench('cloth');
    for (let i = 0; i < 9; i++) m.ball(random.range(-0.4, 0.4), -0.03, random.range(-0.6, 0.6), [random.range(0.12, 0.26), random.range(0.05, 0.08), random.range(0.14, 0.3)], LEAVES[(i % 3) * 2] as Tone, 7, 4);
    // Small leaves in rosettes, like stonecrop.
    for (let i = 0; i < 46; i++) {
      const [x, z, a] = [random.range(-0.36, 0.36), random.range(-0.55, 0.55), random.range(0, 6.28)];
      const [cos, sin, long, h] = [Math.cos(a), Math.sin(a), random.range(0.1, 0.2), random.range(0.05, 0.2)];
      m.quad([[x, 0.01, z], [x + cos * long * 0.5 - sin * 0.05, h * 0.7, z + sin * long * 0.5 + cos * 0.05], [x + cos * long, h, z + sin * long], [x + cos * long * 0.5 + sin * 0.05, h * 0.7, z + sin * long * 0.5 - cos * 0.05]], LEAVES[(i + 1) % 5] as Tone, [0.6, 0.95, 1.2, 0.95]);
    }
  });

// ---------------------------------------------------------------------------------------- houses

interface Shape {
  /** Along the ridge, and from the ridge's level part to the edge of the slope. */
  long: number;
  deep: number;
  /** Half the width of the level part on top. */
  flat: number;
  /** Height of the street below the ridge (negative). */
  below: number;
  seed: number;
  /** Windows are missing where nobody sees them: [front, back]. */
  ends?: readonly [boolean, boolean];
}

/** A house with its ridge along -Z; the origin is the middle of its highest line. */
function house(k: PieceKit, { long, deep, flat, below, seed, ends = [true, true] }: Shape): THREE.Group {
  const { random } = k;
  const clay = CLAYS[seed % 3] as readonly Tone[];
  const wallTone = WALLS[(seed * 3) % WALLS.length] as Tone;
  const reach = deep + OVER;
  const top = flat > 0 ? -0.05 : 0;
  const [edge, eaves] = [flat + reach, top - STEEP * reach];
  const wx = flat + deep - 0.5;
  const wy = top - STEEP * (deep - 0.5) - 0.16;
  const end = long / 2 - 0.42;
  return made((bench) => {
    const m = bench('plaster');
    const wood = bench('wood');
    if (flat > 0) ridgeTiles(m, [0, 0.02, long / 2], [0, 0, -1], long, flat * 2 + 0.24, 0.3, clay, random);
    else ridgeTiles(m, [0, 0.2, long / 2 + 0.1], [0, 0, -1], long + 0.2, 1.3, 0.42, clay, random);
    for (const side of [-1, 1]) {
      pantiles(m, { from: [side * Math.max(0, flat - 0.12), top - 0.06, long / 2], along: [0, 0, -1], down: [side * COS, -SIN, 0], long, deep: (reach + (flat > 0 ? 0.12 : 0)) / COS, clay, random, moss: random.range(0.3, 0.6) });
      // Eaves with a gutter, and boards along the gables.
      m.quad(side > 0 ? [[wx, wy, long / 2], [edge, eaves - 0.12, long / 2], [edge, eaves - 0.12, -long / 2], [wx, wy, -long / 2]] : [[-edge, eaves - 0.12, long / 2], [-wx, wy, long / 2], [-wx, wy, -long / 2], [-edge, eaves - 0.12, -long / 2]], DARK, 0.8);
      m.tube([[side * (edge + 0.1), eaves - 0.08, long / 2 + 0.05], [side * (edge + 0.1), eaves - 0.14, -long / 2 - 0.05]], 0.17, 6, PATINA[seed % 4] as Tone);
      for (const z of [end + 0.2, -end - 0.2]) wood.beam([side * (flat * 0.9 + 0.02), top - 0.3, z], [side * (edge - 0.05), eaves - 0.2, z], 0.42, 0.2, tone('#8a6248'), 0.05);
      // The long walls, seen from the side only.
      const wall = new Wall([side * wx, 0, 0], [side, 0, 0]);
      wall.rise(m, -end, end, below, wy, wallTone);
      wall.slab(m, -end, end, wy - 0.5, wy - 0.12, 0.2, CREAM);
      const count = Math.max(1, Math.floor((long - 2) / 4.8));
      for (let i = 0; i < count; i++) for (const row of [0, 1]) {
        const v = wy - 3.4 - row * 4.4;
        if (v < below + 1) continue;
        const u = ((i + 0.5) / count - 0.5) * (long - 2);
        wall.window(bench, u, v, 1.3, 1.9, { lit: random.next() < 0.66, seed: seed + i * 3 + row });
      }
    }
    // The gables.
    for (const [z, out, open] of [[end, 1, ends[0]], [-end, -1, ends[1]]] as const) {
      const wall = new Wall([0, 0, z], [0, 0, out]);
      wall.rise(m, -wx, wx, below, wy, wallTone);
      wall.face(m, [[-wx, wy], [wx, wy], [flat * 0.8, top - 0.36], [-flat * 0.8, top - 0.36]], wallTone);
      for (const u of [-wx, wx]) wall.slab(m, Math.min(u, u * 0.9), Math.max(u, u * 0.9), below, wy - 0.1, 0.12, CREAM);
      wall.slab(m, -wx, wx, wy - 0.5, wy - 0.12, 0.24, CREAM);
      if (!open) continue;
      const shutters = SHUTTERS[seed % 4] as Tone;
      if (deep > 3.4) wall.window(bench, 0, wy + 0.36, 1.35, Math.min(1.9, -wy - 1.5), { lit: true, seed, round: true });
      for (let v = wy - 3.5, row = 0; v > below + 1.2 && row < 3; v -= 4.5, row++) {
        for (const u of wx > 4.6 ? [-wx * 0.56, wx * 0.56] : [0]) wall.window(bench, u, v, 1.5, 2.1, { lit: random.next() < 0.8, seed: seed + row + Math.round(u), ...(row < 2 ? { shutters } : {}) });
      }
    }
  });
}

/** Flowers under the upper windows of a gable, ivy at its corner. `turn`: how the house stands, `at`: where its origin is. */
function green(k: PieceKit, s: Shape, at: Point = [0, 0, 0], turn = 0): void {
  const { random, assets } = k;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const place = (x: number, y: number, z: number): Point => [at[0] + x * cos + z * sin, at[1] + y, at[2] - x * sin + z * cos];
  const wx = s.flat + s.deep - 0.5;
  const wy = -0.05 - STEEP * (s.deep - 0.5) - 0.16;
  const end = s.long / 2 - 0.42;
  for (const [z, out] of [[end, 1], [-end, -1]] as const) {
    const v = wy - 3.5;
    for (const u of wx > 4.6 ? [-wx * 0.56, wx * 0.56] : [0]) if (v > s.below + 1.2 && random.next() < 0.75) k.grow(windowBox(assets, random.int(0, 1)), place(u, v - 0.2, z + out * 0.16), [0.95, 0.95, 0.9], { turn: turn + (out > 0 ? 0 : Math.PI), color: '#ffffff' });
    if (random.next() < 0.6) k.grow(ivyWall(assets, random.int(0, 2)), place(random.pick([-1, 1]) * wx * 0.82, wy + 0.2, z + out * 0.1), random.range(0.9, 1.15), { turn: turn + (out > 0 ? 0 : Math.PI), color: '#ffffff' });
  }
  for (let i = 0; i < s.long / 5; i++) {
    const side = random.pick([-1, 1]);
    const down = random.range(s.flat, s.flat + s.deep);
    k.grow(tuft(assets, i), place(side * down, -STEEP * (down - s.flat) + 0.04, random.range(-0.47, 0.47) * s.long), random.range(0.7, 1.3), { turn: random.range(0, 6), color: '#ffffff' });
  }
}

/** A house whose ridge runs along the way. The slopes beside it are solids of their own, right after it. */
const ridged = (land: Land): PieceMaker => (solid, k) => {
  const slope = land.solids.find(({ id }) => id === solid.id + 1) as Solid;
  const shape: Shape = { long: solid.halfS * 2, deep: slope.halfX * 2 - 0.05, flat: solid.halfX, below: k.below, seed: solid.id };
  green(k, shape);
  return house(k, shape);
};

/** A house whose ridge lies across the way; the solid is the near half of its roof. */
const gabled: PieceMaker = (solid, k) => {
  const half = solid.halfS * 2;
  const rise = STEEP * solid.halfS;
  const shape: Shape = { long: solid.halfX * 2, deep: half, flat: 0, below: k.below - rise, seed: solid.id };
  const turn = Math.PI / 2;
  green(k, shape, [0, rise, -solid.halfS], turn);
  const inner = house(k, shape);
  inner.rotation.y = turn;
  inner.position.set(0, rise, -solid.halfS);
  const root = new THREE.Group();
  root.add(inner);
  return root;
};

/** Half a roof, which ends in the great window of a painter's studio, high above the street. */
const studio: PieceMaker = (solid, k) => {
  const { random } = k;
  const seed = solid.id;
  const [half, wide] = [solid.halfS, solid.halfX];
  const rise = STEEP * half;
  const clay = CLAYS[seed % 3] as readonly Tone[];
  const wall = WALLS[(seed * 3) % WALLS.length] as Tone;
  return made((bench) => {
    const m = bench('plaster');
    pantiles(m, { from: [-wide, rise, -half - 0.1], along: [1, 0, 0], down: [0, -SIN, COS], long: wide * 2, deep: (half * 2 + 0.6) / COS, clay, random, moss: 0.5 });
    m.beam([-wide - 0.1, rise + 0.02, -half - 0.02], [wide + 0.1, rise + 0.02, -half - 0.02], 0.34, 0.5, PATINA[0] as Tone, 0.1);
    const [low, wz] = [-rise - 0.5, half - 0.2];
    const front = new Wall([0, 0, wz], [0, 0, 1]);
    front.rise(m, -wide + 0.4, wide - 0.4, k.below, low, wall);
    front.slab(m, -wide + 0.4, wide - 0.4, low - 0.6, low - 0.2, 0.24, CREAM);
    m.tube([[-wide - 0.1, -rise - 0.44, half + 0.5], [wide + 0.1, -rise - 0.5, half + 0.5]], 0.18, 6, PATINA[2] as Tone);
    for (const u of [-3.6, 0, 3.6]) for (const v of [low - 4, low - 8.6]) front.window(bench, u, v, 1.5, 2.1, { lit: random.next() < 0.8, seed: seed + Math.round(u + v), shutters: SHUTTERS[seed % 4] as Tone });
    for (const side of [-1, 1]) {
      const flank = new Wall([side * (wide - 0.4), 0, 0], [side, 0, 0]);
      // Seen from outside its high end is on the other side.
      const [a, b] = side > 0 ? [-wz, half - 0.1] : [-half + 0.1, wz];
      flank.rise(m, a, b, k.below, low, wall);
      flank.face(m, side > 0 ? [[a, low], [b, low], [b, rise - 0.3]] : [[a, low], [b, low], [a, rise - 0.3]], wall);
      for (const u of [-half * 0.5, half * 0.2]) flank.window(bench, side > 0 ? u : -u, -rise - 3, 1.4, 2, { lit: random.next() < 0.7, seed: seed + Math.round(u) });
    }
    // The studio window: warm glass from side to side.
    const back = new Wall([0, 0, -half + 0.05], [0, 0, -1]);
    back.rise(m, -wide + 0.4, wide - 0.4, k.below, rise, wall);
    const glass = bench('window');
    const [a, b, y0, y1] = [-wide + 1.6, wide - 1.6, rise - 7.4, rise - 1];
    back.slab(m, a - 0.3, b + 0.3, y0 - 0.3, y1 + 0.3, 0.12, CREAM);
    back.face(glass, [[a, y0], [b, y0], [b, y1], [a, y1]], tone('#ffb858'), (v) => 1.05 - 0.4 * ((v - y0) / (y1 - y0)), 0.14);
    for (let i = 0; i <= 6; i++) back.slab(m, a + ((b - a) * i) / 6 - 0.07, a + ((b - a) * i) / 6 + 0.07, y0, y1, 0.1, LEAD, 0.14);
    for (let i = 1; i < 4; i++) back.slab(m, a, b, y0 + ((y1 - y0) * i) / 4 - 0.06, y0 + ((y1 - y0) * i) / 4 + 0.06, 0.1, LEAD, 0.14);
  });
};

/** A low roof between high ones: sheets of old copper with seams, a rim of stone, and skylights that shine. */
const lowRoof: PieceMaker = (solid, k) => {
  const { random } = k;
  const [w, d] = [solid.halfX, solid.halfS];
  const seed = solid.id;
  const g = made((bench) => {
    const m = bench('plaster');
    const wall = WALLS[(seed * 3 + 1) % WALLS.length] as Tone;
    shaft(m, w, d - 0.02, -0.3, k.below, wall);
    capstone(m, 0, -0.02, 0, w + 0.24, d, 0.55, SANDSTONE[seed % 4] as Tone);
    // Sheets of copper, each a little different.
    const count = Math.round(w * 1.3);
    for (let i = 0; i < count; i++) {
      const [x0, x1] = [-w + 0.4 + (i / count) * (2 * w - 0.8), -w + 0.4 + ((i + 1) / count) * (2 * w - 0.8)];
      const copper = PATINA[(i * 5 + seed) % 4] as Tone;
      m.quad([[x0, 0, d], [x1, 0, d], [x1, 0, -d], [x0, 0, -d]], copper, random.range(0.78, 1.02));
      m.beam([x0, 0.02, d], [x0, 0.02, -d], 0.12, 0.14, copper, 0.03);
    }
    // Low walls at both sides, beyond what she stands on.
    for (const side of [-1, 1]) block(m, side * (w + 0.1), -0.1, 0, 0.44, 0.75, d * 2, SANDSTONE[(seed + 1) % 4] as Tone, 0.1);
    const glass = bench('window');
    for (let i = 0; i < (d * w) / 34; i++) {
      const x = random.pick([-1, 1]) * random.range(3.4, w - 2.6);
      const z = random.range(-d + 1.6, d - 1.6);
      if (d < 2) break;
      block(m, x, -0.1, z, 2.5, 0.2, 1.9, LEAD, 0.05);
      glass.quad([[x - 1.05, 0.12, z + 0.75], [x + 1.05, 0.12, z + 0.75], [x + 1.05, 0.12, z - 0.75], [x - 1.05, 0.12, z - 0.75]], tone('#ffb04c'), 0.9);
      for (const q of [-0.35, 0.35]) block(m, x + q, 0.1, z, 0.08, 0.05, 1.5, LEAD, 0.01);
    }
  });
  return g;
};

// --------------------------------------------------------------------------------------- chimneys

/** A chimney of bricks as large as a room, with a wide cap of stone. One can stand on it and climb up its sides. */
const chimney: PieceMaker = (solid, k) => {
  const { random } = k;
  const [w, d] = [solid.halfX, solid.halfS];
  return made((bench) => {
    const m = bench('plaster');
    const [a, b] = [SANDSTONE[solid.id % 4] as Tone, SANDSTONE[(solid.id + 2) % 4] as Tone];
    capstone(m, 0, 0, 0, w + 0.14, d + 0.14, 0.52, a, 0.16);
    capstone(m, 0, -0.5, 0, w - 0.02, d - 0.02, 0.36, b, 0.08);
    const low = bricks(m, w - 0.2, d - 0.2, -0.84, 9, random);
    capstone(m, 0, low + 0.08, 0, w + 0.02, d + 0.02, 0.4, b, 0.1);
    shaft(m, w - 0.1, d - 0.1, low - 0.2, k.below, WALLS[(solid.id * 3) % WALLS.length] as Tone);
    // Two flues with a grate, so that nobody falls in.
    for (const x of [-0.42, 0.42]) {
      const [q, r] = [w * 0.34, d * 0.42];
      m.quad([[x * w - q, 0.025, r], [x * w + q, 0.025, r], [x * w + q, 0.025, -r], [x * w - q, 0.025, -r]], DARK, 0.45);
      for (let i = -1; i <= 1; i++) m.beam([x * w + (i * q) / 1.6, 0.05, r], [x * w + (i * q) / 1.6, 0.05, -r], 0.09, 0.08, LEAD, 0.02);
    }
  });
};

/** A tall stack of bricks beside the way, with clay pots on it. Its origin is the middle of its cap; it reaches down into a roof. */
export const stack = (assets: Assets, kind: number): string =>
  forge(assets, `roofs stack ${kind % 2}`, (bench) => {
    const random = new Random(`stack ${kind % 2}`);
    const m = bench('plaster');
    const [w, d] = kind % 2 ? [1.9, 1.3] : [1.5, 1.5];
    capstone(m, 0, 0, 0, w + 0.34, d + 0.34, 0.4, SANDSTONE[2] as Tone);
    capstone(m, 0, -0.38, 0, w + 0.12, d + 0.12, 0.34, SANDSTONE[0] as Tone, 0.08);
    const low = bricks(m, w, d, -0.7, 15, random);
    shaft(m, w + 0.06, d + 0.06, low, low - 5, WALLS[kind % 2] as Tone);
    for (const x of kind % 2 ? [-0.8, 0.8] : [-0.6, 0.65]) m.lathe([x, 0, 0], [0, 1, 0], [[0, 0.46], [0.8, 0.38], [0.84, 0.47], [1.08, 0.47], [1.08, 0.34], [0.6, 0.001]], 12, CLAYS[2]?.[kind % 3] as Tone);
  });

/** The top of a tower: a terrace with a rim of stone and a lit room below it. */
const turret: PieceMaker = (solid, k) => {
  const { random } = k;
  const [w, d] = [solid.halfX, solid.halfS];
  const seed = solid.id;
  return made((bench) => {
    const m = bench('plaster');
    const stone = SANDSTONE[seed % 4] as Tone;
    const wall = WALLS[(seed * 3) % WALLS.length] as Tone;
    capstone(m, 0, 0, 0, w + 0.2, d + 0.2, 0.5, stone, 0.14);
    capstone(m, 0, -0.48, 0, w - 0.1, d - 0.1, 0.4, SANDSTONE[(seed + 1) % 4] as Tone, 0.1);
    paving(bench, w - 0.25, d - 0.25, random);
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      block(m, x * (w + 0.05), -0.02, z * (d + 0.05), 0.5, 0.34, 0.5, stone, 0.06);
      m.ball(x * (w + 0.05), 0.62, z * (d + 0.05), 0.34, SANDSTONE[2] as Tone, 12, 8);
    }
    shaft(m, w - 0.5, d - 0.5, -0.8, k.below, wall);
    for (const [out, half, off] of [[[0, 0, 1], w - 0.5, d - 0.5], [[0, 0, -1], w - 0.5, d - 0.5], [[1, 0, 0], d - 0.5, w - 0.5], [[-1, 0, 0], d - 0.5, w - 0.5]] as const) {
      const side = new Wall([out[0] * off, 0, out[2] * off], out);
      for (const u of [-half, half]) side.slab(m, Math.min(u, u - Math.sign(u) * 0.7), Math.max(u, u - Math.sign(u) * 0.7), k.below, -0.8, 0.12, stone);
      side.slab(m, -half, half, -5.6, -5.2, 0.2, stone);
      for (const u of half > 3.4 ? [-half * 0.44, half * 0.44] : [0]) {
        side.window(bench, u, -4.4, 1.5, 2.7, { lit: true, seed: seed + Math.round(u), round: true });
        side.window(bench, u, -9, 1.4, 2, { lit: random.next() < 0.6, seed: seed + 2 });
      }
    }
  });
};

/** Slabs of stone in rows, level at y = 0, with their middle at `z`. */
export function paving(bench: Bench, halfX: number, halfZ: number, random: Random, colors: readonly Tone[] = SANDSTONE, z = 0): void {
  const m = bench('plaster');
  const rows = Math.max(1, Math.round(halfZ / 0.8));
  for (let i = 0; i < rows; i++) {
    const [z0, z1] = [z + halfZ - (i / rows) * halfZ * 2, z + halfZ - ((i + 1) / rows) * halfZ * 2];
    let x = -halfX;
    let first = i % 2 === 1;
    while (x < halfX - 0.01) {
      let next = x + (first ? 0.9 : 1.9) * random.range(0.8, 1.2);
      first = false;
      if (halfX - next < 0.6) next = halfX;
      const y = random.range(0.015, 0.05);
      m.quad([[x + 0.04, y, z0 - 0.04], [next - 0.04, y, z0 - 0.04], [next - 0.04, y, z1 + 0.04], [x + 0.04, y, z1 + 0.04]], random.pick(colors), random.range(0.8, 1.06), [x, z0]);
      x = next;
    }
  }
}

/** Ivy on a lattice at the wall of a house: whoever has fallen climbs back here. */
const ivyLattice: PieceMaker = (solid, k) => {
  const { random, assets } = k;
  const [w, l] = [solid.halfX, solid.halfS];
  const tall = solid.top - solid.bottom;
  for (const [z, turn] of [[l, 0], [-l, Math.PI]] as const) for (let y = 0.1; y > -tall + 2; y -= 4.4) for (let x = -w + 0.6; x < w - 0.2; x += 1.3) k.grow(ivyWall(assets, random.int(0, 2)), [x, y, z], random.range(0.75, 1), { turn, color: '#ffffff' });
  return made((bench) => {
    const wood = bench('wood');
    for (let x = -w + 0.15; x <= w; x += (w * 2 - 0.3) / Math.max(2, Math.round(w * 1.8))) wood.beam([x, -tall, 0], [x, -0.05, 0], 0.16, 0.2, tone('#9a7048'), 0.03);
    for (let y = -0.3; y > -tall; y -= 1.05) wood.beam([-w, y, 0.08], [w, y, 0.08], 0.16, 0.18, tone('#b08456'), 0.03);
  });
};

export const housePieces = (land: Land): Readonly<Record<string, PieceMaker>> => ({ house: ridged(land), gable: gabled, ramp: studio, yard: lowRoof, chimney, turret, ivy: ivyLattice });
