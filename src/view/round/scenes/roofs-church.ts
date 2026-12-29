import * as THREE from 'three';

import type { Assets } from '../../assets';
import type { Mesher, Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { type Bench, block, GOLD } from '../../scenes/town-kit';
import { dress } from '../../surface';
import type { PieceMaker } from '../pieces';
import { tone } from '../shapes';
import { ivyWall, paving } from './roofs-houses';
import { bricks, capstone, CLAYS, pantiles, PATINA, ridgeTiles, SANDSTONE, Wall } from './roofs-kit';
import { made } from './square-stalls';

/** The church: its tower with the green onion dome that one sees from everywhere, the roof of the nave, and the way up to the gallery. */

const PALE = tones('#ecdcc0', '#e2d0b2');
const OAK = tones('#7a543c', '#8e6446');
const IRON = new THREE.Color('#4c4a58');
const WARM = tones('#ffb44a', '#ffc870', '#ff9c3c');
const GLASS = tones('#ffb044', '#ff7a4a', '#ffd070', '#8fb4ff', '#f0607a', '#7ad0a8');
const STEEP = 0.6;
const COS = Math.cos(Math.atan(STEEP));
const SIN = Math.sin(Math.atan(STEEP));

/** A tall window with a pointed or round top, lit from inside; `stained`: panes in many colours. */
function lancet(bench: Bench, wall: Wall, u: number, v: number, wide: number, high: number, o: { stained?: boolean; seed?: number; louvres?: boolean } = {}): void {
  const m = bench('plaster');
  const half = wide / 2;
  const arch = (r: number, low: number): [number, number][] => {
    const top = v + high - half;
    return [[u - r, low], [u + r, low], ...Array.from({ length: 11 }, (_, i): [number, number] => [u + Math.cos((i / 10) * Math.PI) * r, top + Math.sin((i / 10) * Math.PI) * r * 1.2])];
  };
  wall.face(m, arch(half + 0.42, v - 0.4), SANDSTONE[2] as Tone, () => 1, 0.06);
  if (o.louvres) {
    wall.face(m, arch(half, v), tone('#3c3238'), () => 1, 0.1);
    for (let y = v + 0.2; y < v + high - half; y += 0.62) wall.slab(m, u - half, u + half, y, y + 0.3, 0.2, OAK[1] as Tone, 0.1);
  } else {
    wall.face(bench('window'), arch(half, v), WARM[(o.seed ?? 0) % 3] as Tone, (y) => 1.05 - 0.45 * ((y - v) / high), 0.1);
    if (o.stained) {
      const rows = Math.round(high / 1.1);
      for (let i = 0; i < rows; i++) for (const s of [-1, 1]) {
        const [y0, y1] = [v + 0.1 + (i / rows) * (high - half), v + ((i + 1) / rows) * (high - half)];
        wall.face(bench('window'), [[u + (s < 0 ? -half + 0.08 : 0.08), y0], [u + (s < 0 ? -0.08 : half - 0.08), y0], [u + (s < 0 ? -0.08 : half - 0.08), y1], [u + (s < 0 ? -half + 0.08 : 0.08), y1]], GLASS[(i * 5 + (s > 0 ? 2 : 0) + (o.seed ?? 0)) % 6] as Tone, () => 0.8, 0.13);
      }
    }
    wall.slab(m, u - 0.06, u + 0.06, v, v + high, 0.07, IRON, 0.12);
    for (let y = v + 1.1; y < v + high - half * 0.6; y += 1.1) wall.slab(m, u - half, u + half, y - 0.05, y + 0.05, 0.07, IRON, 0.12);
  }
  wall.slab(m, u - half - 0.6, u + half + 0.6, v - 0.7, v - 0.36, 0.5, SANDSTONE[0] as Tone);
}

/** The four sides of a pier: [direction, half its width, distance of the wall]. */
const sides = (w: number, l: number): readonly (readonly [Point, number, number])[] => [[[0, 0, 1], w, l], [[0, 0, -1], w, l], [[1, 0, 0], l, w], [[-1, 0, 0], l, w]];

/** A part of the church from the street up to y = `top`: pale walls, corners of dressed stone, cornices. */
function pier(m: Mesher, w: number, l: number, top: number, below: number, wall: Tone = PALE[0] as Tone, x = 0, z = 0): void {
  for (const [out, half, off] of sides(w, l)) {
    const face = new Wall([x + out[0] * off, 0, z + out[2] * off], out);
    face.rise(m, -half, half, below, top, wall);
    let n = 0;
    for (let y = top; y > Math.max(below, top - 18); y -= 1.1) {
      const long = n++ % 2 ? 0.8 : 1.25;
      for (const s of [-1, 1]) face.slab(m, s > 0 ? half - long : -half - 0.02, s > 0 ? half + 0.02 : -half + long, y - 1.04, y - 0.04, 0.1, SANDSTONE[n % 4] as Tone);
    }
  }
}

// ----------------------------------------------------------------------------------- the pieces

/** A buttress of rough blocks: good to climb. */
const buttress: PieceMaker = (solid, k) => {
  const [w, l] = [solid.halfX, solid.halfS];
  k.grow(ivyWall(k.assets, 2), [w * 0.5, -0.6, l + 0.05], 1.1, { turn: 0, color: '#ffffff' });
  return made((bench) => {
    const m = bench('plaster');
    capstone(m, 0, 0, 0, w + 0.1, l + 0.1, 0.5, SANDSTONE[2] as Tone, 0.14);
    paving(bench, w - 0.3, l - 0.3, k.random);
    const low = bricks(m, w - 0.12, l - 0.12, -0.48, 9, k.random, { tones: SANDSTONE, high: 0.86, long: 1.9 });
    capstone(m, 0, low + 0.1, 0, w + 0.2, l + 0.2, 0.4, SANDSTONE[0] as Tone, 0.12);
    pier(m, w, l, low - 0.28, k.below);
  });
};

/** The long roof of the nave. The slopes beside its ridge are solids of their own. */
const nave: PieceMaker = (solid, k) => {
  const { random } = k;
  const long = solid.halfS * 2;
  const [flat, deep] = [solid.halfX, 6.5];
  const clay = CLAYS[1] as readonly Tone[];
  const reach = deep + 0.5;
  const [wx, wy] = [flat + deep - 0.6, -0.06 - STEEP * (deep - 0.6) - 0.2];
  const end = long / 2 - 0.4;
  return made((bench) => {
    const m = bench('plaster');
    ridgeTiles(m, [0, 0.02, long / 2], [0, 0, -1], long, flat * 2 + 0.24, 0.3, clay, random);
    for (const s of [-1, 1]) {
      pantiles(m, { from: [s * (flat - 0.12), -0.1, long / 2], along: [0, 0, -1], down: [s * COS, -SIN, 0], long, deep: (reach + 0.12) / COS, clay, random, moss: 0.52 });
      m.tube([[s * (flat + reach + 0.1), -0.16 - STEEP * reach, long / 2], [s * (flat + reach + 0.1), -0.2 - STEEP * reach, -long / 2]], 0.22, 7, PATINA[2] as Tone);
      const wall = new Wall([s * wx, 0, 0], [s, 0, 0]);
      wall.rise(m, -end, end, k.below, wy, PALE[0] as Tone);
      wall.slab(m, -end, end, wy - 0.7, wy - 0.1, 0.3, SANDSTONE[2] as Tone);
      for (let i = 0; i < 12; i++) {
        const u = -end + 5.2 + i * 10.4;
        lancet(bench, wall, u, wy - 12.4, 2.6, 9.6, { stained: true, seed: i });
        for (const [w, y] of [[1.9, wy - 4.4], [2.6, wy - 9], [3.2, k.below]] as const) wall.slab(m, u + 4.4, u + 6, k.below, y, w, SANDSTONE[i % 4] as Tone);
      }
    }
    for (const [z, out] of [[end, 1], [-end, -1]] as const) {
      const wall = new Wall([0, 0, z], [0, 0, out]);
      wall.rise(m, -wx, wx, k.below, wy, PALE[1] as Tone);
      wall.face(m, [[-wx, wy], [wx, wy], [flat * 0.8, -0.4], [-flat * 0.8, -0.4]], PALE[1] as Tone);
      wall.slab(m, -wx, wx, wy - 0.6, wy, 0.4, SANDSTONE[2] as Tone);
      for (const s of [-1, 1]) wall.slab(m, s > 0 ? wx - 1.3 : -wx, s > 0 ? wx : -wx + 1.3, k.below, wy - 0.6, 0.24, SANDSTONE[0] as Tone);
      if (out < 0) continue;
      rose(bench, wall, 0, -3.3, 1.9);
      for (const u of [-5, 5]) lancet(bench, wall, u, wy - 9.6, 2, 7.4, { stained: true, seed: Math.round(u) + 5 });
    }
  });
};

/** A round window with petals of coloured glass. */
function rose(bench: Bench, wall: Wall, u: number, v: number, r: number): void {
  const m = bench('plaster');
  const glass = bench('window');
  const ring = (q: number, n: number): [number, number][] => Array.from({ length: n }, (_, i): [number, number] => [u + Math.cos((i / n) * Math.PI * 2) * q, v + Math.sin((i / n) * Math.PI * 2) * q]);
  wall.face(m, ring(r + 0.5, 28), SANDSTONE[2] as Tone, () => 1, 0.08);
  wall.face(glass, ring(r, 28), WARM[0] as Tone, () => 0.8, 0.14);
  const at = (a: number, q: number, w: number): Point => wall.at(u + Math.cos(a) * q, v + Math.sin(a) * q, w);
  for (let i = 0; i < 12; i++) {
    const [a, b] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
    const c = (a + b) / 2;
    glass.quad([at(a + 0.05, r * 0.4, 0.17), at(c, r * 0.94, 0.17), at(c, r * 0.94, 0.17), at(b - 0.05, r * 0.4, 0.17)], GLASS[i % 6] as Tone, 0.85);
    m.tube([at(a, r * 0.3, 0.2), at(a, r, 0.2)], 0.08, 5, SANDSTONE[0] as Tone);
  }
  for (const q of [r, r * 0.36]) m.tube(Array.from({ length: 28 }, (_, i) => at((i / 28) * Math.PI * 2, q, 0.2)), 0.13, 6, SANDSTONE[2] as Tone, { closed: true });
}

/** A little block of stone on the ridge that carried a cross once. */
const pinnacle: PieceMaker = (solid) =>
  made((bench) => {
    const m = bench('plaster');
    const [w, l] = [solid.halfX, solid.halfS];
    capstone(m, 0, 0, 0, w, l, 0.36, SANDSTONE[2] as Tone, 0.1);
    block(m, 0, -1.7, 0, w * 2 - 0.3, 1.4, l * 2 - 0.3, SANDSTONE[0] as Tone, 0.12);
    for (const [out, half, off] of sides(w - 0.15, l - 0.15)) new Wall([out[0] * off, 0, out[2] * off], out).slab(m, -half * 0.6, half * 0.6, -1.24, -0.5, 0.08, SANDSTONE[3] as Tone);
  });

/** A stair tower behind thick ivy. */
const ivywall: PieceMaker = (solid, k) => {
  const [w, l] = [solid.halfX, solid.halfS];
  const { random } = k;
  const tall = solid.top - solid.bottom;
  // Thick in the middle, where one climbs, and in ragged strands beside it.
  for (let x = -w + 1; x < w - 0.6; x += 1.7) for (let y = 0.1; y > -Math.min(tall, 14); y -= random.range(3.6, 5.4)) if (Math.abs(x) < 2.4 || random.next() < 0.5) k.grow(ivyWall(k.assets, random.int(0, 2)), [x + random.range(-0.4, 0.4), y, l + 0.04], random.range(0.9, 1.2), { turn: 0, color: '#ffffff' });
  for (const s of [-1, 1]) k.grow(ivyWall(k.assets, 1), [s * (w + 0.05), -0.2, 0], 1.1, { turn: (s * Math.PI) / 2, color: '#ffffff' });
  return made((bench) => {
    const m = bench('plaster');
    capstone(m, 0, 0, 0, w + 0.14, l + 0.14, 0.5, SANDSTONE[2] as Tone, 0.14);
    paving(bench, w - 0.3, l - 0.3, random);
    capstone(m, 0, -0.5, 0, w - 0.05, l - 0.05, 0.44, SANDSTONE[1] as Tone, 0.1);
    pier(m, w - 0.2, l - 0.2, -0.9, k.below);
    for (const s of [-1, 1]) {
      const wall = new Wall([s * (w - 0.2), 0, 0], [s, 0, 0]);
      lancet(bench, wall, 0, -7.4, 1.5, 4, { seed: 1 });
      lancet(bench, wall, 0, -15, 1.5, 4, { seed: 2 });
    }
  });
};

/** The open belfry: a floor of stone, strong frames, and the great bell above the way. */
const belfry: PieceMaker = (solid, k) => {
  const [w, l] = [solid.halfX, solid.halfS];
  const root = made((bench) => {
    const m = bench('plaster');
    capstone(m, 0, 0, 0, w + 0.14, l + 0.14, 0.6, SANDSTONE[2] as Tone, 0.16);
    paving(bench, w - 0.3, l - 0.3, k.random);
    capstone(m, 0, -0.6, 0, w - 0.1, l - 0.1, 0.5, SANDSTONE[0] as Tone, 0.12);
    pier(m, w - 0.3, l - 0.3, -1.1, k.below);
    for (const [out, half, off] of sides(w - 0.3, l - 0.3)) {
      const wall = new Wall([out[0] * off, 0, out[2] * off], out);
      for (const u of [-half * 0.45, half * 0.45]) lancet(bench, wall, u, -9.4, 2.2, 6.6, { louvres: true });
      wall.slab(m, -half, half, -11.4, -10.8, 0.3, SANDSTONE[2] as Tone);
      for (const u of [-half * 0.45, half * 0.45]) lancet(bench, wall, u, -18.6, 1.9, 5.4, { seed: Math.round(u) + 6 });
    }
    // The frame of the bell at both sides of the way.
    const wood = bench('wood');
    for (const s of [-1, 1]) {
      for (const z of [-2.4, 2.4]) wood.beam([s * (w - 0.5), 0, z], [s * (w - 1.1), 11.4, z * 0.4], 0.62, 0.62, OAK[0] as Tone, 0.1, z);
      wood.beam([s * (w - 0.7), 5.4, -2], [s * (w - 0.7), 5.4, 2], 0.44, 0.44, OAK[1] as Tone, 0.08);
      wood.beam([s * (w - 1), 7.6, 0], [s * 1.8, 11.1, 0], 0.44, 0.44, OAK[1] as Tone, 0.08);
      for (const z of [-1, 1]) block(m, s * (w - 0.5), 0, z * (l - 0.7), 0.9, 2.4, 0.9, SANDSTONE[1] as Tone, 0.12);
      for (const z of [-1, 1]) m.ball(s * (w - 0.5), 2.7, z * (l - 0.7), 0.46, SANDSTONE[2] as Tone, 12, 8);
    }
    wood.beam([-w + 0.6, 11.5, 0], [w - 0.6, 11.5, 0], 0.9, 0.9, OAK[0] as Tone, 0.12);
  });
  const bell = dress(k.assets.clone('bell'));
  bell.position.set(0, 10.4, 0);
  bell.scale.setScalar(1.06);
  root.add(bell);
  return root;
};

/** The last step below the gallery. */
const step: PieceMaker = (solid, k) => {
  const [w, l] = [solid.halfX, solid.halfS];
  return made((bench) => {
    const m = bench('plaster');
    capstone(m, 0, 0, 0, w + 0.14, l + 0.14, 0.6, SANDSTONE[2] as Tone, 0.16);
    paving(bench, w - 0.3, l - 0.3, k.random);
    pier(m, w - 0.3, l - 0.3, -0.6, k.below);
    for (const [out, half, off] of sides(w - 0.3, l - 0.3)) {
      const wall = new Wall([out[0] * off, 0, out[2] * off], out);
      for (const [v, high] of [[-9, 6.4], [-20, 7]] as const) lancet(bench, wall, 0, v, Math.min(2.6, half), high, { stained: true, seed: Math.round(off + v) + 40 });
    }
  });
};

export const CHURCH_PIECES: Readonly<Record<string, PieceMaker>> = { buttress, nave, pinnacle, ivywall, belfry, step };

// ------------------------------------------------------------------------------------- the tower

/** Radius of the onion dome at its heights, both as shares. */
const ONION: readonly (readonly [number, number])[] = [[0, 0.82], [0.03, 0.96], [0.07, 0.94], [0.1, 0.84], [0.15, 0.88], [0.22, 1.06], [0.3, 1.17], [0.38, 1.18], [0.46, 1.08], [0.54, 0.88], [0.62, 0.64], [0.7, 0.44], [0.78, 0.32], [0.88, 0.25], [1, 0.22]];

/** The tower from the street to the star on its top. `level`: height of the gallery, where its square part ends. */
export function churchTower(assets: Assets, half: number, level: number): THREE.Group {
  const root = made((bench) => {
    const m = bench('plaster');
    pier(m, half, half, level - 0.6, 0);
    for (const [out, h, off] of sides(half, half)) {
      const wall = new Wall([out[0] * off, 0, out[2] * off], out);
      for (const y of [level * 0.3, level * 0.6]) wall.slab(m, -h - 0.2, h + 0.2, y, y + 0.7, 0.44, SANDSTONE[2] as Tone);
      lancet(bench, wall, 0, level * 0.1, 2.4, 8, { stained: true, seed: Math.round(out[0] + 2) });
      lancet(bench, wall, 0, level * 0.38, 2.4, 8, { seed: 1 });
      for (const u of [-h * 0.4, h * 0.4]) lancet(bench, wall, u, level * 0.65, 2.2, 7.4, { louvres: true });
      for (const s of [-1, 1]) wall.slab(m, s > 0 ? h - 1.6 : -h, s > 0 ? h : -h + 1.6, 0, level - 0.6, 0.3, SANDSTONE[1] as Tone);
    }
    capstone(m, 0, level, 0, half + 0.8, half + 0.8, 0.8, SANDSTONE[2] as Tone, 0.24);
    capstone(m, 0, level - 0.8, 0, half + 0.4, half + 0.4, 0.6, SANDSTONE[0] as Tone, 0.2);
    // The round storey with its windows, and the dome.
    const r = half * 0.82;
    m.lathe([0, level, 0], [0, 1, 0], [[0, r + 0.5], [0.8, r + 0.5], [0.9, r], [9, r], [9.1, r + 0.7], [9.9, r + 0.9], [10, r * 0.9]], 32, PALE[0] as Tone);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const out: Point = [Math.sin(a), 0, Math.cos(a)];
      lancet(bench, new Wall([out[0] * r, level, out[2] * r], out), 0, 2, 1.7, 5.4, { seed: i });
      const b = a + Math.PI / 8;
      block(m, Math.sin(b) * (r + 0.1), level + 0.8, Math.cos(b) * (r + 0.1), 0.8, 8.2, 0.8, SANDSTONE[2] as Tone, 0.12);
    }
    const dome = bench('plaster');
    const high = half * 2.05;
    const copper = PATINA;
    dome.lathe([0, level + 10, 0], [0, 1, 0], ONION.map(([h, w]) => [h * high, w * half] as const), 40, (_t, i) => copper[(i * 3) % 4] as Tone, (_t, a) => 1 + 0.03 * Math.abs(Math.sin(a * 8)));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      dome.tube(ONION.map(([h, w]): Point => [Math.cos(a) * w * half * 1.03, level + 10 + h * high, Math.sin(a) * w * half * 1.03]), 0.12, 5, copper[1] as Tone);
    }
    // The lantern with its own little dome.
    const y = level + 10 + high;
    const q = half * 0.3;
    m.lathe([0, y, 0], [0, 1, 0], [[-0.1, q * 1.5], [0.3, q * 1.5], [0.32, q], [3.6, q], [3.7, q * 1.5], [4.1, q * 1.6], [4.2, q]], 20, PALE[1] as Tone);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const out: Point = [Math.sin(a), 0, Math.cos(a)];
      const wall = new Wall([out[0] * q, y, out[2] * q], out);
      wall.face(bench('window'), [[-0.42, 0.7], [0.42, 0.7], [0.42, 3.1], [-0.42, 3.1]], WARM[1] as Tone, () => 1.15, 0.06);
    }
    dome.lathe([0, y + 4.1, 0], [0, 1, 0], ONION.map(([h, w]) => [h * high * 0.42, w * half * 0.36] as const), 24, copper[2] as Tone);
    const top = y + 4.1 + high * 0.42;
    const gold = bench('gold');
    gold.lathe([0, top, 0], [0, 1, 0], [[-0.4, 0.5], [0, 0.3], [2.2, 0.14]], 10, GOLD[0] as Tone);
    gold.ball(0, top + 2.6, 0, 0.8, GOLD[1] as Tone, 16, 10);
    gold.tube([[0, top + 3, 0], [0, top + 7.4, 0]], 0.16, 6, GOLD[0] as Tone);
    gold.tube([[-1.3, top + 5.8, 0], [1.3, top + 5.8, 0]], 0.16, 6, GOLD[0] as Tone);
  });
  // Clocks on all four sides.
  for (const [i, [out]] of sides(half, half).entries()) {
    const face = dress(assets.clone('clock_face'));
    face.scale.setScalar(half / 9.4);
    face.position.set(out[0] * (half + 0.5), level * 0.905, out[2] * (half + 0.5));
    face.rotation.y = [0, Math.PI, Math.PI / 2, -Math.PI / 2][i] as number;
    root.add(face);
  }
  return root;
}

/** A nave with a red roof as one sees it from far away; the origin is on the street below its middle, its ridge runs along Z. */
export function distantNave(long: number, half: number, ridge: number): THREE.Group {
  return made((bench) => {
    const m = bench('plaster');
    const eaves = ridge * 0.58;
    const end = long / 2;
    for (const s of [-1, 1]) {
      new Wall([s * (half - 0.6), 0, 0], [s, 0, 0]).rise(m, -end, end, 0, eaves, PALE[0] as Tone);
      const [a, b] = s > 0 ? [end, -end] : [-end, end];
      m.quad([[s * half, eaves - 0.2, a], [s * half, eaves - 0.2, b], [0, ridge, b], [0, ridge, a]], CLAYS[1]?.[0] as Tone, 1);
    }
    const gable = new Wall([0, 0, end], [0, 0, 1]);
    gable.rise(m, -half + 0.6, half - 0.6, 0, eaves, PALE[1] as Tone);
    gable.face(m, [[-half + 0.6, eaves], [half - 0.6, eaves], [0, ridge - 0.4]], PALE[1] as Tone);
    rose(bench, gable, 0, eaves - 4.4, 3.1);
    for (const u of [-4.4, 4.4]) lancet(bench, gable, u, eaves - 13, 1.9, 6.4, { stained: true, seed: Math.round(u) + 5 });
  });
}

