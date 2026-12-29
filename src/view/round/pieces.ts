import * as THREE from 'three';

import { fbm } from '../../core/noise';
import { Random } from '../../core/rng';
import { type Offset, offset, type Solid, standing } from '../../round/land';
import type { Land } from '../../round/land';
import type { Assets } from '../assets';
import { place } from '../place';
import type { Scatter } from '../scatter';
import { dress, type MoonShadow } from '../surface';
import { board, border, bough, boulder, clamp, cushion, disc, ease, ivy, join, lerp, mottled, part, skin, type Sprout, tone, trunk, turned, type Vec } from './shapes';

/**
 * What one sees of the things she stands on and climbs. Every look has a maker; a round can bring makers of its own. The origin of a piece
 * is the middle of its upper side, -Z runs along the way and X to the right. A piece fills its solid exactly on top, and reaches at most a
 * little beyond it at the sides: whoever stands at the edge must not seem to float.
 */

export interface PieceKit {
  assets: Assets;
  random: Random;
  /** Height of the country below the piece, relative to its upper side (negative). */
  below: number;
  season: Season;
  /** Puts a plant of the game's library on the piece or beside it. `color` = that of its leaves, otherwise one of the season. */
  grow(model: string, at: Vec, scale: number | Vec, more?: { turn?: number; tilt?: number; color?: string }): void;
}

/** Colours of the plants on the pieces. */
export interface Season {
  moss: string;
  /** Leaves of the trees and bushes; `dry` ones lose their own green. */
  leaves: readonly string[];
  /** Otherwise `leaves` only tint the green of the models. */
  dry: boolean;
  bark: string;
  wood: string;
  rock: string;
}

export const AUTUMN: Season = { moss: '#66752c', leaves: ['#e8902a', '#d9552b', '#c23a2a', '#f0b840', '#d97a24'], dry: true, bark: '#7a5a42', wood: '#c39a68', rock: '#8f8a86' };

export type PieceMaker = (solid: Solid, k: PieceKit) => THREE.Object3D;

const WHITE = tone('#ffffff');

/** Rise of the upper side at a place of the piece. */
const slope = (solid: Solid) => (x: number, z: number): number => solid.riseX * x - solid.riseS * z;

/** A group of parts. */
export function group(...parts: readonly (THREE.Object3D | null)[]): THREE.Group {
  const g = new THREE.Group();
  for (const each of parts) if (each) g.add(each);
  return g;
}

// -------------------------------------------------------------------------------- wood and stone

/** A log that lies on the ground: across the way or along it, whichever is longer. */
export const log: PieceMaker = (solid, k) => {
  const { random, season } = k;
  const across = solid.halfX > solid.halfS;
  const long = (across ? solid.halfX : solid.halfS) * 2 + 0.3;
  const wide = across ? solid.halfS : solid.halfX;
  const tall = (solid.top - solid.bottom) / 2;
  const r = Math.max(wide + 0.04, Math.min(tall, wide * 1.35));
  const seed = random.range(0, 40);
  const bark = tone(season.bark);
  const at = (t: number, y = -r): Vec => (across ? [t * long, y, 0] : [0, y, -t * long]);
  const g = group(
    part(bough([at(-0.5), at(-0.17, -r + 0.05), at(0.17, -r - 0.04), at(0.5)], (t) => r * (1 + 0.07 * Math.sin(t * 3 + seed)) * (0.97 + 0.05 * t), (_t, a, place, out) => mottled(out, bark, place, 0.2, 0.8, seed).multiplyScalar(0.75 + 0.35 * Math.max(0, Math.sin(a))), { sides: 16, rows: Math.round(long * 1.2) + 4, rough: 0.07, seed }), 'bark', 'still'),
    part(join([disc(at(-0.5), across ? [-1, 0, 0] : [0, 0, 1], r * 0.97, tone('#e2c08c'), tone('#8a5f3a')), disc(at(0.5), across ? [1, 0, 0] : [0, 0, -1], r * 1.02, tone('#e2c08c'), tone('#8a5f3a'))]), 'wood'),
  );
  // Moss on its back, a few stubs of branches, and something that grows on it.
  const pads: THREE.BufferGeometry[] = [];
  for (let x = -long / 2 + 1; x < long / 2 - 0.6; x += random.range(1.6, 3.4)) {
    const [hx, hz] = across ? [random.range(0.6, 1.3), r * 0.62] : [r * 0.62, random.range(0.6, 1.3)];
    pads.push(cushion(hx, hz, random, tone(season.moss), { y: -0.05, x: across ? x : 0, z: across ? 0 : x, lift: (px, pz) => -((across ? pz : px) ** 2) / (r * 1.9) }));
  }
  if (pads.length > 0) g.add(part(join(pads), 'moss'));
  const stubs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < Math.round(long / 5); i++) {
    const t = random.range(-0.42, 0.42);
    const side = random.pick([-1, 1]);
    const [x, , z] = at(t);
    const out: Vec = across ? [x + random.range(-0.5, 0.5), -r + 0.7, side * (r + 0.55)] : [side * (r + 0.55), -r + 0.7, z + random.range(-0.5, 0.5)];
    stubs.push(bough([[x, -r, z], [lerp(x, out[0], 0.7), -r + 0.35, lerp(z, out[2], 0.7)], out], (s) => 0.26 - 0.1 * s, (_t, _a, place, c) => mottled(c, bark, place), { sides: 8, rows: 6 }));
  }
  if (stubs.length > 0) g.add(part(join(stubs), 'bark', 'still'));
  for (let i = 0; i < Math.round(long / 6); i++) {
    const t = random.range(-0.45, 0.45) * long;
    const side = random.pick([-1, 1]) * (r * 0.8);
    k.grow(random.pick(['fern_a', 'grass_a', 'grass_b']), across ? [t, -r * 2 + 0.1, side * 1.3] : [side * 1.3, -r * 2 + 0.1, t], random.range(0.35, 0.6));
  }
  return g;
};

/** The stump of a tree that has been cut or broken, down to the ground. */
export const stump: PieceMaker = (solid, k) => {
  const { random, season } = k;
  const r = Math.min(solid.halfS, solid.halfX);
  const tall = Math.max(solid.top - solid.bottom, Math.min(-k.below + 0.4, 9));
  const seed = random.range(0, 40);
  const bark = tone(season.bark);
  const body = trunk(r * 1.02, tall, (deep, _a, place, out) => mottled(out, bark, place, 0.22, 0.7, seed).multiplyScalar(1 - 0.25 * (deep / tall)), { foot: 0.45, footTall: Math.min(2, tall * 0.6), furrow: 0.06, furrows: 9, seed });
  const top = disc([0, -0.03, 0], [0, 1, 0], r * 1.02, tone('#e8c795'), tone('#8d6238'), 22);
  const g = group(part(body, 'bark', 'still'), part(top, 'wood'));
  g.add(part(cushion(r * 0.5, r * 0.45, random, tone(season.moss), { y: 0, thick: 0.07, x: random.range(-0.3, 0.3) * r, z: random.range(0.2, 0.5) * r }), 'moss'));
  if (tall > 1.4) {
    // Bracket fungi like little stairs.
    const shelves: THREE.BufferGeometry[] = [];
    const a = random.range(0.3, 2.8);
    for (let i = 0; i < 3; i++) shelves.push(turned([Math.cos(a + i * 0.3) * r * 1.05, -0.7 - i * 0.55, Math.sin(a + i * 0.3) * r * 1.05], [[-0.13, 0.02], [-0.04, 0.3], [0.02, 0.36], [0.07, 0.24], [0.08, 0.01]], (j, _a, _p, c) => c.copy(tone(['#f0d8a8', '#e8b060', '#c9762f', '#a85a24', '#a85a24'][j] as string)), { sides: 12 }));
    g.add(part(join(shelves), 'cap', 'matt'));
  }
  k.grow('grass_b', [r * 1.2, -tall + 0.3, r * 0.4], 0.5);
  k.grow('fern_a', [-r * 1.25, -tall + 0.3, r * 0.3], 0.42);
  return g;
};

/** A boulder with a level top; `mossy`: how much of it is covered. */
const stony = (mossy: number, square: number): PieceMaker => (solid, k) => {
  const { random, season } = k;
  const tall = Math.max(solid.top - solid.bottom, Math.min(-k.below + 0.5, 14));
  const base = tone(season.rock);
  const seed = random.range(0, 60);
  const moss = tone(season.moss);
  const big = Math.min(solid.halfX, solid.halfS);
  const [wall, cap] = boulder(
    solid.halfX + 0.05,
    solid.halfS + 0.05,
    tall,
    (deep, place, out) => mottled(out, base, place, 0.2, 0.5, seed).multiplyScalar(0.95 - 0.3 * (deep / tall)),
    (place, out) => mottled(out, base, place, 0.15, 0.6, seed).multiplyScalar(1.08),
    { square, seed, bulge: Math.min(0.5, big * 0.16), rough: Math.min(0.35, big * 0.14), edge: Math.min(0.35, big * 0.2), riseX: solid.riseX, riseS: solid.riseS, sides: clamp(Math.round((solid.halfX + solid.halfS) * 4), 20, 60) },
  );
  const g = group(part(wall, 'rock'), part(cap, 'rock'));
  if (mossy > 0) g.add(part(cushion(solid.halfX * mossy, solid.halfS * mossy, random, moss, { y: 0.01, thick: 0.06, square: 4, lift: slope(solid) }), 'moss'));
  if (big > 1.6) {
    for (let i = 0; i < 3; i++) {
      const a = random.range(0, 6.28);
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const r = border(solid.halfX, solid.halfS, cos, sin, square) + 0.8;
      k.grow(random.pick(['fern_a', 'bush_a', 'grass_b']), [cos * r, -tall + 0.4, sin * r], random.range(0.4, 0.75));
    }
  }
  return g;
};

/** Boards or half logs side by side on bearers: the paths of the forest post. */
export const branch: PieceMaker = (solid, k) => {
  const { random, season } = k;
  const { halfX, halfS } = solid;
  const wood = tone(season.wood);
  const bark = tone(season.bark);
  const lift = slope(solid);
  const count = Math.max(2, Math.round((halfS * 2) / 0.85));
  const each = (halfS * 2) / count;
  const planks: THREE.BufferGeometry[] = [];
  const undersides: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const z = -halfS + (i + 0.5) * each;
    const reach = halfX + random.range(-0.06, 0.14);
    const seed = random.range(0, 40);
    // Half logs: level on top, round below.
    undersides.push(bough([[-reach, -0.08, z], [0, -0.1, z], [reach, -0.08, z]], () => each * 0.52, (_t, a, place, out) => mottled(out, bark, place, 0.2, 0.8, seed).multiplyScalar(0.8 + 0.2 * Math.sin(a)), { sides: 10, rows: 6, seed, flat: 0.85 }));
    planks.push(board([random.range(-0.03, 0.03), -0.045 + lift(0, z), z], [reach * 2 - 0.05, 0.1, each * 0.96], mottled(new THREE.Color(), wood, new THREE.Vector3(i * 3.1, seed, z), 0.12, 1), { bevel: 0.04, shift: seed, turn: random.range(-0.015, 0.015) }));
  }
  const g = group(part(join(undersides), 'bark', 'still'), part(join(planks), 'wood'));
  // Two bearers below, and ropes that hold everything together.
  const bearers: THREE.BufferGeometry[] = [];
  const ropes: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * halfX * 0.62;
    bearers.push(bough([[x, -0.62, halfS + 0.3], [x * 1.05, -0.66, 0], [x, -0.6, -halfS - 0.3]], () => 0.2, (_t, _a, place, out) => mottled(out, bark, place), { sides: 8, rows: 6 }));
    for (let i = 0; i < count; i += 2) {
      const z = -halfS + (i + 0.5) * each;
      ropes.push(skin(2, 10, (row, n, out) => {
        const a = (n / 10) * Math.PI * 2;
        out.set(x + Math.cos(a) * 0.24, -0.32 + Math.sin(a) * 0.36, z + (row === 0 ? 0.09 : -0.09));
      }, (_i, _n, _p, out) => out.copy(tone('#e6cf9c'))));
    }
  }
  g.add(part(join(bearers), 'bark', 'still'), part(join(ropes), 'cloth'));
  g.add(part(cushion(halfX * 0.4, halfS * 0.34, random, tone(season.moss), { y: 0, thick: 0.05, x: random.range(-0.4, 0.4) * halfX, z: random.range(-0.4, 0.4) * halfS }), 'moss'));
  // Leaves hang over its ends.
  k.grow('bush_a', [-halfX - 0.35, -1.1, random.range(-0.5, 0.5) * halfS], 0.42);
  k.grow('bush_b', [halfX + 0.35, -1.2, random.range(-0.5, 0.5) * halfS], 0.36);
  return g;
};

/** A large nest of twigs with a soft floor. */
export const nest: PieceMaker = (solid, k) => {
  const { random, season } = k;
  const { halfX, halfS } = solid;
  const twigs: THREE.BufferGeometry[] = [];
  const colors = [tone('#8a6644'), tone('#6e5036'), tone('#a98658'), tone(season.bark)];
  const count = Math.round((halfX + halfS) * 13);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 * 3 + random.range(-0.2, 0.2);
    const turn = random.range(0.5, 0.95);
    const low = random.range(-0.75, -0.08);
    const wide = 1.02 + 0.1 * Math.sin((low + 0.75) * 2.6);
    const at = (angle: number, y: number): Vec => {
      const r = border(halfX, halfS, Math.cos(angle), Math.sin(angle), 3) * wide;
      return [Math.cos(angle) * r, y, Math.sin(angle) * r];
    };
    const base = colors[i % colors.length] as THREE.Color;
    twigs.push(bough([at(a - turn * 0.5, low + random.range(-0.12, 0.12)), at(a, low), at(a + turn * 0.5, low + random.range(-0.12, 0.12))], (t) => 0.085 * (1 - 0.6 * Math.abs(t - 0.5)), (_t, _a, _p, out) => out.copy(base), { sides: 5, rows: 6, rough: 0 }));
  }
  const floor = cushion(halfX * 1.02, halfS * 1.02, random, tone('#c9a45e'), { y: -0.06, thick: 0.06, square: 3.4 });
  const under = turned([0, -1.25, 0], [[0, 0.1], [0.25, 0.75], [0.7, 0.96], [1.1, 1]], (_i, _a, place, out) => mottled(out, tone('#6e5036'), place, 0.3, 2), { sides: 26, wideX: halfX, wideZ: halfS });
  const g = group(part(join(twigs), 'bark', 'still'), part(floor, 'litter'), part(under, 'bark', 'still'));
  for (let i = 0; i < 4; i++) {
    const a = random.range(0, 6.28);
    k.grow(random.pick(['bush_a', 'bush_b']), [Math.cos(a) * halfX * 1.1, -1.5, Math.sin(a) * halfS * 1.1], random.range(0.3, 0.45));
  }
  return g;
};

/** A fly agaric with a springy cap. */
export const mushroom: PieceMaker = (solid, k) => {
  const { random } = k;
  const r = Math.min(solid.halfX, solid.halfS) * 1.16;
  const tall = Math.max(solid.top - solid.bottom, Math.min(-k.below + 0.2, 3));
  const red = tone('#d62f22');
  const cream = tone('#fff0d2');
  const cap = turned([0, 0, 0], [[-0.5, r * 0.2], [-0.56, r * 0.72], [-0.52, r * 1.0], [-0.38, r * 1.04], [-0.2, r * 0.93], [-0.06, r * 0.62], [0, r * 0.3], [0.01, 0.01]], (i, a, place, out) => {
    if (i < 2) out.copy(cream).multiplyScalar(0.72 + 0.14 * Math.sin(a * 26));
    else mottled(out, red, place, 0.12, 1.2);
  }, { sides: 34, wobble: 0.05, seed: random.range(0, 9) });
  const dots: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4;
    const share = Math.sqrt((i + 0.6) / 17) * 0.92;
    const y = -0.42 * share ** 3.2;
    const size = random.range(0.09, 0.17) * (r / 1.7);
    dots.push(turned([Math.cos(a) * r * share, y - 0.02, Math.sin(a) * r * share], [[-0.03, size], [0.04, size * 0.85], [0.07, 0.01]], (_i, _a, _p, out) => out.copy(cream), { sides: 8, wobble: 0.3, seed: i }));
  }
  const stem = turned([0, -tall, 0], [[0, r * 0.42], [0.15, r * 0.4], [tall * 0.35, r * 0.27], [tall - 0.62, r * 0.24], [tall - 0.5, r * 0.34]], (i, _a, place, out) => mottled(out, cream, place, 0.08, 2).multiplyScalar(i < 2 ? 0.78 : 0.95), { sides: 18, wobble: 0.08 });
  const skirt = turned([0, -0.95, 0], [[0, r * 0.4], [0.12, r * 0.36], [0.22, r * 0.25]], (i, a, _p, out) => out.copy(cream).multiplyScalar(0.85 + 0.12 * Math.sin(a * 18) - 0.1 * i), { sides: 26, wobble: 0.1 });
  return group(part(join([cap, skirt]), 'cap', 'matt'), part(join([...dots, stem]), 'cap', 'matt'));
};

/** Logs tied together, with a little flag of the post. */
export const raft: PieceMaker = (solid, k) => {
  const { random, season } = k;
  const { halfX, halfS } = solid;
  const count = Math.round((halfX * 2) / 0.8);
  const each = (halfX * 2) / count;
  const logs: THREE.BufferGeometry[] = [];
  const ends: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const x = -halfX + (i + 0.5) * each;
    const long = halfS + random.range(-0.12, 0.25);
    const r = each * 0.52;
    const seed = random.range(0, 40);
    logs.push(bough([[x, -r, long], [x, -r, 0], [x, -r, -long]], () => r, (_t, a, place, out) => mottled(out, tone(season.wood), place, 0.16, 0.8, seed).multiplyScalar(0.72 + 0.3 * Math.max(0, Math.sin(a))), { sides: 12, rows: 8, seed, rough: 0.03 }));
    for (const end of [1, -1]) ends.push(disc([x, -r, end * long], [0, 0, end], r, tone('#f0d6a4'), tone('#9a6c40')));
  }
  const ropes = [-0.68, 0.68].map((t) => bough([[-halfX - 0.05, -0.02, t * halfS], [0, 0.05, t * halfS], [halfX + 0.05, -0.02, t * halfS]], () => 0.09, (t2, _a, _p, out) => out.copy(tone('#e6cf9c')).multiplyScalar(0.85 + 0.15 * Math.sin(t2 * 90)), { sides: 7, rows: 24, rough: 0 }));
  const x = halfX - 0.3;
  const z = halfS - 0.4;
  const pole = bough([[x, -0.4, z], [x + 0.03, 1.2, z], [x, 2.5, z]], () => 0.07, (_t, _a, _p, out) => out.copy(tone('#8a6644')), { sides: 7, rows: 6, rough: 0 });
  const flag = skin(2, 8, (i, n, out) => out.set(x + 0.05 + n * 0.14, 2.4 - i * 0.62 + Math.sin(n * 0.9) * 0.06, z + Math.sin(n * 0.8) * 0.12), (_i, n, _p, out) => out.copy(tone(n > 2 && n < 6 ? '#ffc21a' : '#1f3a7a')), true);
  return group(part(join([...logs, ...ends, pole]), 'wood'), part(join([...ropes, flag]), 'cloth'));
};

/** A platform of boards with a railing at the sides and a lantern. */
export const balcony: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const { random, season } = k;
  const wood = tone(season.wood);
  const dark = tone('#7c5836');
  const boards: THREE.BufferGeometry[] = [];
  const count = Math.max(3, Math.round((halfX * 2) / 0.62));
  for (let i = 0; i < count; i++) {
    const x = -halfX + ((i + 0.5) * halfX * 2) / count;
    boards.push(board([x, -0.09, 0], [(halfX * 2) / count - 0.04, 0.18, halfS * 2 + random.range(-0.1, 0.1)], mottled(new THREE.Color(), wood, new THREE.Vector3(i * 2.7, 0, 1), 0.14, 1), { shift: i * 1.7 }));
  }
  for (const z of [-1, 1]) boards.push(board([0, -0.3, z * halfS * 0.72], [halfX * 2 + 0.2, 0.26, 0.26], dark));
  for (const side of [-1, 1]) {
    for (const z of [-1, 1]) boards.push(board([side * (halfX - 0.08), 0.55, z * (halfS - 0.12)], [0.17, 1.15, 0.17], dark, { bevel: 0.04 }));
    boards.push(board([side * (halfX - 0.08), 1.12, 0], [0.13, 0.12, halfS * 2], dark), board([side * (halfX - 0.08), 0.6, 0], [0.08, 0.1, halfS * 2], dark));
    // Struts to the trunk below.
    boards.push(board([side * halfX * 0.7, -0.95, -halfS * 0.35], [0.2, 1.7, 0.2], dark, { tilt: -0.6 }));
  }
  const g = group(part(join(boards), 'wood'));
  k.grow('bush_a', [-halfX, -1.0, halfS * 0.6], 0.3);
  k.grow('bush_b', [halfX, -1.0, halfS * 0.5], 0.3);
  return g;
};

// ------------------------------------------------------------------------------------- trunks

interface BarkLook {
  shade(deep: number, a: number, place: THREE.Vector3, out: THREE.Color, seed: number): void;
  furrow: number;
  furrows: number;
  /** Leaves around the upper part: model, size, how many. */
  crown: readonly string[];
}

const BARKS: Readonly<Record<string, BarkLook>> = {
  birch: {
    shade(deep, a, _place, out, seed) {
      // White, with dark marks that lie across.
      const mark = fbm(Math.cos(a) * 1.5 + seed, deep * 2.6, Math.sin(a) * 1.5, 2);
      out.copy(tone('#f1ece0')).lerp(tone('#3a322e'), clamp((mark - 0.22) * 5, 0, 0.9));
    },
    furrow: 0.02,
    furrows: 3,
    crown: ['bush_a', 'bush_b'],
  },
  beech: {
    shade: (_deep, _a, place, out, seed) => void mottled(out, tone('#8f8a80'), place, 0.18, 0.6, seed),
    furrow: 0.035,
    furrows: 4,
    crown: ['bush_a', 'bush_b'],
  },
  pine: {
    shade: (deep, _a, place, out, seed) => void mottled(out, tone('#a86a42'), place, 0.24, 0.8, seed).lerp(tone('#6b4a35'), clamp(deep / 26, 0, 0.8)),
    furrow: 0.06,
    furrows: 8,
    crown: ['bush_a'],
  },
};

/** A tree without its top: she climbs up and stands on it. Leafy boughs grow out of it behind her back. */
const tree = (name: string): PieceMaker => (solid, k) => {
  const { random } = k;
  const look = BARKS[name] as BarkLook;
  const r = solid.halfS;
  const tall = solid.top - Math.min(solid.bottom, solid.top + k.below - 0.6);
  const seed = random.range(0, 50);
  const body = trunk(r, tall, (deep, a, place, out) => look.shade(deep, a, place, out, seed), { foot: 0.55, footTall: Math.min(2.4, tall * 0.25), furrow: look.furrow, furrows: look.furrows, seed, bent: 0.05, sides: clamp(Math.round(r * 16), 14, 40) });
  const top = disc([0, -0.03, 0], [0, 1, 0], r, tone('#f0d2a0'), tone('#96683c'), 18);
  const g = group(part(body, 'bark', 'still'), part(top, 'wood'));
  // Boughs only on the side away from the camera and at the sides, so that she can always be seen.
  const boughs: THREE.BufferGeometry[] = [];
  const count = tall > 6 ? Math.round(tall / 3.2) + 2 : 2;
  for (let i = 0; i < count; i++) {
    const deep = lerp(1.6, tall * 0.62, i / Math.max(1, count - 1));
    const a = -Math.PI / 2 + (i % 2 ? 1 : -1) * random.range(0.5, 1.45);
    const long = random.range(1.7, 3) * clamp(r, 0.8, 1.6);
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    boughs.push(bough([[cos * r * 0.7, -deep, sin * r * 0.7], [cos * (r + long * 0.5), -deep + long * 0.22, sin * (r + long * 0.5)], [cos * (r + long), -deep + long * 0.55, sin * (r + long)]], (t) => 0.24 * r * (1 - 0.75 * t) + 0.03, (_t, b, place, out) => look.shade(place.y * -1, b, place, out, seed), { sides: 8, rows: 8 }));
    k.grow(random.pick(look.crown), [cos * (r + long * 0.95), -deep + long * 0.1, sin * (r + long * 0.95)], random.range(0.5, 0.8) * clamp(r, 0.85, 1.5));
  }
  // Its crown to both sides of the top; ahead she can see where she is going.
  if (tall > 6) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + side * random.range(0.85, 1.75);
        const far = r + random.range(1.5, 2.9);
        k.grow(random.pick(look.crown), [Math.cos(a) * far, -random.range(1.4, 4.6), Math.sin(a) * far], random.range(0.85, 1.3) * clamp(r, 0.85, 1.4));
      }
    }
  }
  if (boughs.length > 0) g.add(part(join(boughs), 'bark', 'still'));
  if (k.below > -30) {
    k.grow('fern_a', [r * 1.7, -tall + 0.5, r * 0.8], 0.5);
    k.grow('grass_b', [-r * 1.6, -tall + 0.5, r], 0.6);
  }
  return g;
};

// -------------------------------------------------------------------------------------- ropes

/** A liana (or a rope) one can run along, with leaves and little flags. */
const line = (color: string, leaves: boolean, flags: readonly string[]): PieceMaker => (solid, k) => {
  const { random } = k;
  const { halfS, aside, sag, riseS } = solid;
  const at = (t: number): Vec => [(aside / 2) * t, riseS * halfS * t - sag * (1 - t * t) - 0.2, -halfS * t];
  const n = Math.max(6, Math.round(halfS));
  const base = tone(color);
  const strands: THREE.BufferGeometry[] = [];
  for (let s = 0; s < 3; s++) {
    const turn = (s / 3) * Math.PI * 2;
    // Three strands that wind around each other.
    const wound = Array.from({ length: n * 5 + 1 }, (_, i): Vec => {
      const t = i / (n * 5);
      const [x, y, z] = at(lerp(-1.02, 1.02, t));
      const a = turn + t * halfS * 2.6;
      return [x + Math.cos(a) * 0.11, y + Math.sin(a) * 0.11, z];
    });
    strands.push(bough(wound, () => 0.11, (_t, _a, place, out) => mottled(out, base, place, 0.2, 2), { sides: 6, rows: n * 5 + 1, rough: 0 }));
  }
  const g = group(part(join(strands), leaves ? 'bark' : 'cloth', leaves ? 'still' : ''));
  for (let i = 1; i < n; i += 2) {
    const [x, y, z] = at(lerp(-1, 1, i / n));
    if (leaves) k.grow('grass_a', [x + random.pick([-0.2, 0.2]), y - 0.35, z], [0.5, random.range(0.35, 0.6), 0.5]);
  }
  if (flags.length > 0) {
    const cloths: THREE.BufferGeometry[] = [];
    for (let i = 1; i < n * 2; i++) {
      const [x, y, z] = at(lerp(-1, 1, i / (n * 2)));
      const color2 = tone(flags[i % flags.length] as string);
      cloths.push(skin(2, 2, (row, j, out) => out.set(x, y - 0.12 - row * 0.5, z + (row === 0 ? (j - 1) * 0.2 : (j - 1) * 0.02)), (_i, _j, _p, out) => out.copy(color2), true));
    }
    g.add(part(join(cloths), 'cloth'));
  }
  return g;
};

// ------------------------------------------------------------------------------------- roots

/** A mighty root: something to run along, or a wall to run around. */
export const root: PieceMaker = (solid, k) => {
  const { random, season } = k;
  const { halfX, halfS } = solid;
  const tall = Math.max(solid.top - solid.bottom, Math.min(-k.below + 0.4, 8));
  const bark = tone('#80603f');
  const seed = random.range(0, 60);
  const alongX = halfX > halfS;
  const [wall, cap] = boulder(
    halfX + 0.05,
    halfS + 0.05,
    tall,
    (deep, place, out) => mottled(out, bark, place, 0.24, 0.6, seed).multiplyScalar(1 - 0.35 * (deep / tall)),
    (place, out) => mottled(out, bark, place, 0.2, 0.7, seed).multiplyScalar(1.1),
    { square: 5, seed, bulge: 0.7, rough: 0.45, edge: Math.min(1, tall * 0.25), sides: clamp(Math.round((halfX + halfS) * 3.2), 26, 90), riseX: solid.riseX, riseS: solid.riseS },
  );
  const g = group(part(wall, 'bark', 'still'), part(cap, 'bark', 'still'));
  // Smaller roots that creep down its sides.
  const veins: THREE.BufferGeometry[] = [];
  const long = Math.max(halfX, halfS);
  for (let i = 0; i < Math.round(long * 0.9); i++) {
    const t = random.range(-0.95, 0.95) * long;
    const side = random.pick([-1, 1]);
    const w = Math.min(halfX, halfS);
    const drift = random.range(-1.5, 1.5);
    const spot = (out: number, y: number, more: number): Vec => (alongX ? [t + drift * more, y, side * out] : [side * out, y, t + drift * more]);
    veins.push(bough([spot(w * 0.7, -0.1, 0), spot(w + 0.35, -tall * 0.35, 0.4), spot(w + 0.75, -tall * 0.75, 0.8), spot(w + 1.4, -tall - 0.2, 1.3)], (s) => 0.32 - 0.16 * s, (_t, _a, place, out) => mottled(out, bark, place, 0.22, 0.8, seed), { sides: 8, rows: 12, seed: i }));
  }
  if (veins.length > 0) g.add(part(join(veins), 'bark', 'still'));
  const pads: THREE.BufferGeometry[] = [];
  for (let t = -long + 1.9; t < long - 1.8; t += random.range(2.2, 4)) {
    const w = Math.min(halfX, halfS);
    const [x, z] = alongX ? [t, random.range(-0.3, 0.3) * w] : [random.range(-0.3, 0.3) * w, t];
    pads.push(cushion(alongX ? random.range(0.9, 1.7) : w * 0.6, alongX ? w * 0.5 : random.range(0.9, 1.7), random, tone(season.moss), { y: 0.01, thick: 0.07, x, z, lift: slope(solid) }));
  }
  if (pads.length > 0) g.add(part(join(pads), 'moss'));
  for (let i = 0; i < Math.round(long / 2.5); i++) {
    const t = random.range(-0.95, 0.95) * long;
    const side = random.pick([-1, 1]) * (Math.min(halfX, halfS) + 1.1);
    k.grow(random.pick(['fern_a', 'fern_a', 'grass_b', 'bush_a']), alongX ? [t, -tall + 0.3, side] : [side, -tall + 0.3, t], random.range(0.4, 0.7));
  }
  return g;
};

/** Ivy that turns red. */
const IVY = ['#7f9a3a', '#94a042', '#a8a03a', '#c2602a', '#a8402a', '#d08a34'];

/** A rock face overgrown with ivy: rough, so that she can climb it. */
export const ivyrock: PieceMaker = (solid, k) => {
  const { random } = k;
  const g = stony(0.75, 6)(solid, k) as THREE.Group;
  const tall = Math.max(solid.top - solid.bottom, 3);
  const { halfX, halfS } = solid;
  const stems: THREE.BufferGeometry[] = [];
  const leaves: Sprout[] = [];
  const stem = tone('#8a7048');
  const colors = k.season.dry ? IVY : k.season.leaves;
  // The rock is round at its corners.
  const face = (x: number): number => halfS * (1 - Math.min(1, Math.abs(x / halfX)) ** 6) ** (1 / 6);
  for (let x = -halfX + 0.8; x < halfX - 0.5; x += random.range(0.9, 1.7)) {
    const from = x + random.range(-0.5, 0.5);
    const points: Vec[] = [];
    for (let y = -tall + 0.4; y <= 0; y += 1.4) points.push([from + Math.sin(y * 0.9 + x) * 0.35, y, face(from) + 0.5]);
    if (points.length > 1) stems.push(bough(points, (t) => 0.1 - 0.05 * t, (_t, _a, place, out) => mottled(out, stem, place), { sides: 6, rows: points.length * 3 }));
    // Thick along the stems, and in heaps here and there.
    const lush = random.range(5, 15);
    const heap = random.range(-tall, 0);
    for (let i = 0; i < tall * lush; i++) {
      const y = random.next() < 0.35 ? heap + random.range(-1.3, 1.3) : random.range(-tall + 0.2, 0.15);
      const place: Vec = [from + Math.sin(y * 0.9 + x) * 0.35 + (random.next() + random.next() - 1) * 1.05, clamp(y, -tall + 0.2, 0.2), face(from) + random.range(0.36, 0.66)];
      leaves.push({ at: place, out: [0, 0.1, 1], size: random.range(0.26, 0.5), color: tone(random.pick(colors)) });
    }
  }
  if (stems.length > 0) g.add(part(join(stems), 'bark', 'still'));
  if (leaves.length > 0) g.add(part(ivy(leaves, random), 'cap', 'matt'));
  return g;
};

/** A shelf inside a hollow: a board on pegs. */
export const shelf: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const wood = tone(k.season.wood);
  const pieces = [board([0, -0.14, 0], [halfX * 2, 0.28, halfS * 2], wood, { bevel: 0.08 })];
  for (const x of [-1, 1]) pieces.push(board([x * halfX * 0.7, -0.62, 0], [0.3, 0.8, halfS * 1.7], tone('#8a6644'), { bevel: 0.08 }));
  return group(part(join(pieces), 'wood'));
};

/** A fat round pillow. */
export const pillow: PieceMaker = (solid, k) => {
  const r = Math.min(solid.halfX, solid.halfS);
  const tall = solid.top - solid.bottom;
  const g = turned([0, -tall * 0.5, 0], [[-tall * 0.5, r * 0.5], [-tall * 0.34, r * 0.94], [0, r * 1.06], [tall * 0.3, r * 0.96], [tall * 0.47, r * 0.6], [tall * 0.5, 0.02]], (_i, a, p, out) => mottled(out, tone(Math.sin(a * 6) > 0 ? '#c8443a' : '#f0dcb4'), p, 0.06, 2), { sides: 28, wobble: 0.05, seed: k.random.range(0, 9) });
  return group(part(g, 'cloth'), part(disc([0, 0.01, 0], [0, 1, 0], 0.16, tone('#ffc21a'), tone('#c98a1a'), 10), 'cloth'));
};

/** All looks that more than one round uses. */
export const PIECES: Readonly<Record<string, PieceMaker>> = {
  log,
  stump,
  rock: stony(0.8, 4),
  stone: stony(0.62, 3),
  branch,
  nest,
  mushroom,
  raft,
  balcony,
  root,
  ivyrock,
  shelf,
  pillow,
  birch: tree('birch'),
  beech: tree('beech'),
  pine: tree('pine'),
  vine: line('#7a6a3a', true, []),
  rope: line('#d8bd86', false, []),
  bunting: line('#e8d8b0', false, ['#e85a4a', '#ffc21a', '#3f8fe0', '#6fbf5a', '#fff4d8']),
};

/** Something plain in place of a look that nobody has made yet. */
const plain: PieceMaker = (solid) => {
  if (solid.kind === 'trunk') return group(part(trunk(solid.halfS, solid.top - solid.bottom, (_d, _a, _p, out) => out.copy(tone('#b0a090'))), 'bark', 'still'));
  if (solid.kind === 'rope') return line('#d8bd86', false, [])(solid, { random: new Random('rope') } as PieceKit);
  const tall = solid.top - solid.bottom;
  return group(part(board([0, -tall / 2, 0], [solid.halfX * 2, tall, solid.halfS * 2], WHITE), 'wood'));
};

export interface Piece {
  solid: Solid;
  root: THREE.Object3D;
  /** 1 right after she has jumped off or landed on it, falling to 0. */
  kick: number;
  /** It moves by itself. */
  moves: boolean;
}

const turning = new THREE.Quaternion();
const euler = new THREE.Euler();
const spot = new THREE.Vector3();
const size = new THREE.Vector3();

/** How far a piece can be seen. */
const VIEW = 210;
/** Looks that give way under her. */
const SPRINGY = 0.34;

/** All pieces of a way: made at once, moved like the solids they stand for. */
export class Pieces {
  readonly group = new THREE.Group();
  readonly all: Piece[] = [];
  private readonly o: Offset = { s: 0, x: 0, y: 0 };

  constructor(
    private readonly land: Land,
    makers: Readonly<Record<string, PieceMaker>>,
    assets: Assets,
    season: Season,
    shadow: MoonShadow | null,
    plants: Scatter,
  ) {
    for (const solid of land.solids) {
      const make = makers[solid.look] ?? PIECES[solid.look] ?? plain;
      if (make === plain) console.warn(`No look ${solid.look} (${solid.zone})`);
      const random = new Random(`${solid.look}${solid.id}`);
      const moves = Boolean(solid.move || solid.wheel || solid.call || solid.weak > 0 || solid.bounce > 0);
      const grown: { model: string; matrix: THREE.Matrix4; color: string }[] = [];
      const root = make(solid, {
        assets,
        random,
        below: land.country(solid.s) - solid.top,
        season,
        grow: (model, at, scale, { turn = random.range(0, 6.28), tilt = 0, color = random.pick(season.leaves) } = {}) => {
          turning.setFromEuler(euler.set(tilt, turn, 0, tilt === 0 ? 'YXZ' : 'XYZ'));
          grown.push({ model, matrix: new THREE.Matrix4().compose(spot.set(...at), turning, typeof scale === 'number' ? size.setScalar(scale) : size.set(...scale)), color });
        },
      });
      root.name = solid.look;
      place(root, land.path, solid.s, solid.x, solid.top);
      root.updateMatrixWorld(true);
      for (const { model, matrix, color } of grown) {
        if (moves) {
          const object = dress(assets.clone(model), season.dry ? `dry${color}` : `own${color}`);
          object.applyMatrix4(matrix);
          root.add(object);
        } else plants.add(model, solid.s - matrix.elements[14], matrix.premultiply(root.matrixWorld), season.dry ? { variant: 'dry', color: new THREE.Color(color) } : { color: new THREE.Color(color) });
      }
      root.traverse((node) => (node.matrixAutoUpdate = node === root ? moves : false));
      root.traverse((node) => node.updateMatrix());
      root.updateMatrixWorld(true);
      shadow?.add(root);
      this.group.add(root);
      this.all.push({ solid, root, kick: 0, moves });
    }
  }

  of(solid: Solid | null): Piece | undefined {
    return solid ? this.all.find((piece) => piece.solid === solid) : undefined;
  }

  update(dt: number, s: number, now: number): void {
    const { o, land } = this;
    for (const piece of this.all) {
      const { solid, root } = piece;
      const near = Math.abs(solid.s - s) - solid.halfS;
      root.visible = near < (solid.s > s ? VIEW : 70);
      if (!root.visible || !piece.moves) continue;
      offset(solid, now, o);
      let y = solid.top + o.y;
      const cracks = solid.weak > 0 && solid.worn >= 0;
      if (cracks) {
        const t = now - solid.worn;
        if (standing(solid, now)) {
          // It trembles before it breaks.
          if (t < solid.weak) y += Math.sin(t * 60) * 0.04 * ease(t / solid.weak);
        } else {
          const fallen = t - solid.weak;
          y -= 14 * fallen * fallen;
          root.visible = fallen < 1.1;
        }
      }
      place(root, land.path, solid.s + o.s, solid.x + o.x, y);
      piece.kick = Math.max(0, piece.kick - dt * 1.9);
      if (solid.bounce > 0) {
        const k = piece.kick;
        const wave = Math.sin((1 - k) * 15) * k * k * SPRINGY;
        root.scale.set(1 + wave * 0.35, 1 - wave, 1 + wave * 0.35);
      }
    }
  }

  dispose(): void {
    this.group.traverse((node) => {
      if (node instanceof THREE.Mesh && node.userData.own) (node.geometry as THREE.BufferGeometry).dispose();
    });
  }
}
