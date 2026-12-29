import * as THREE from 'three';

import { fbm } from '../../core/noise';
import type { Random } from '../../core/rng';
import { ice, iceMaterial } from './ice';
import { group, type PieceKit, type PieceMaker, PIECES } from './pieces';
import { board, border, bough, boulder, clamp, cushion, join, lerp, level, mottled, part, skin, tone, trunk, turned, type Vec } from './shapes';
import { SNOWY } from './winter-trees';

/**
 * What she stands on in winter. A round takes `WINTER_PIECES` as a whole or some of them; the group of trees has to be dressed with
 * `winterTrees` before. Snow lies exactly up to the height on which she stands.
 */

const SNOW = tone('#ffffff');
const BLUE = tone('#c3d4f4');
const DEEP = tone('#8ea8da');
/** Colours of the ice: how white, how bright, how much light from inside. */
const frost = (out: THREE.Color, white: number, bright: number, light: number): THREE.Color => out.setRGB(white, bright, light);

// ------------------------------------------------------------------------------ snow and icicles

export interface CapOptions {
  thick?: number;
  /** How far it hangs over the edge. */
  over?: number;
  square?: number;
  lift?: (x: number, z: number) => number;
  sides?: number;
}

/** A thick cover of snow with a soft edge that hangs over. Its upper side is at the height 0. */
export function snowCover(halfX: number, halfZ: number, seed: number, o: CapOptions = {}): THREE.BufferGeometry {
  const { thick = 0.5, over = 0.16, square = 4, lift = () => 0, sides = clamp(Math.round((halfX + halfZ) * 4), 18, 64) } = o;
  const rings = [[0.001, 0.01], [0.55, 0.02], [0.9, 0], [1, -0.1], [1, -0.34], [1, -0.72], [0.94, -0.95]] as const;
  const g = skin(rings.length, sides, (i, k, out) => {
    const a = (k / sides) * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const [share, deep] = rings[i] as readonly [number, number];
    const edge = i > 2 ? over * Math.sin(((i - 2) / 4) * Math.PI) : 0;
    const r = border(halfX, halfZ, cos, sin, square) * share + edge;
    const [x, z] = [cos * r, sin * r];
    // In some places it hangs down like icing.
    const drip = i > 3 ? 1 + 0.9 * Math.max(0, fbm(x * 0.9 + seed, 0, z * 0.9, 3) + 0.12) : 1;
    out.set(x, deep * thick * drip + lift(x, z), z);
  }, (i, _k, p, out) => mottled(out, i < 4 ? SNOW : i < 6 ? BLUE : DEEP, p, 0.03, 1));
  return level(g);
}

/** Icicles that hang from the points of a line; `at` gives a place for 0 to 1. */
export function icicles(random: Random, count: number, long: number, at: (t: number) => Vec): THREE.BufferGeometry | null {
  const all: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = at((i + random.range(0.1, 0.9)) / count);
    const h = long * random.range(0.25, 1) ** 1.4;
    const r = 0.05 + h * 0.085;
    all.push(turned([x, y, z], [[-h, 0.008], [-h * 0.72, r * 0.3], [-h * 0.35, r * 0.68], [0, r]], (k, _a, _p, out) => frost(out, k === 3 ? 0.5 : 0, 1, 0.55 + 0.12 * k), { sides: 6, wobble: 0.3, seed: i }));
  }
  return all.length > 0 ? join(all) : null;
}

/** Icicles around the front of something: the side from which one comes. */
const fringe = (random: Random, halfX: number, halfZ: number, y: number, long: number, dense = 1.6): THREE.Mesh | null => {
  const g = icicles(random, Math.round(halfX * 2 * dense), long, (t) => {
    const x = lerp(-halfX, halfX, t) * 0.96;
    return [x, y, border(halfX, halfZ, x / Math.hypot(x, halfZ), halfZ / Math.hypot(x, halfZ), 4) * (halfZ / Math.hypot(x, halfZ)) * 0.99];
  });
  return g && ice(g);
};

const white = { color: '#ffffff' };
const slope = (solid: Parameters<PieceMaker>[0]) => (x: number, z: number): number => solid.riseX * x - solid.riseS * z;

/** Small things that grow at the foot of something. */
function foot(k: PieceKit, halfX: number, halfZ: number, y: number, count: number): void {
  const { random } = k;
  for (let i = 0; i < count; i++) {
    const a = random.range(0, 6.28);
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const r = border(halfX, halfZ, cos, sin, 4) + random.range(0.5, 1.1);
    k.grow(random.pick([SNOWY.firC, SNOWY.twigs, SNOWY.straw, SNOWY.berries]), [cos * r, y, sin * r], random.range(0.5, 0.9), white);
  }
}

// --------------------------------------------------------------------------------- rock and wood

/** A rock under a thick cover of snow, with icicles at its edge. What is much longer than wide becomes a row of rocks. */
const snowrock = (square: number, long = 1.1): PieceMaker => (solid, k) => {
  const { random, season } = k;
  const { halfX, halfS } = solid;
  const count = Math.round(Math.max(halfX, halfS) / Math.min(halfX, halfS) / 1.7);
  if (count > 1) {
    const across = halfX > halfS;
    const half = Math.max(halfX, halfS) / count;
    const row = Array.from({ length: count }, (_, i) => {
      const at = (2 * i + 1 - count) * half;
      // The ends of a shape are the ends of the row; in between they grow into each other.
      const reach = half + (i > 0 && i < count - 1 ? 0.35 : 0);
      const each = snowrock(Math.min(square, 5), long)({ ...solid, halfX: across ? reach : halfX, halfS: across ? halfS : reach, bottom: solid.bottom - random.range(0, 1.4) }, { ...k, grow: (model, [x, y, z], ...rest) => k.grow(model, across ? [x + at, y, z] : [x, y, z - at], ...rest) }) as THREE.Group;
      each.position.set(across ? at : 0, 0, across ? 0 : -at);
      return each;
    });
    return group(...row);
  }
  const tall = Math.max(solid.top - solid.bottom, Math.min(-k.below + 0.6, 24));
  const big = Math.min(halfX, halfS);
  const seed = random.range(0, 60);
  const base = tone(season.rock);
  const thick = clamp(big * 0.24, 0.28, 0.62);
  const lift = slope(solid);
  const [wall, cap] = boulder(halfX - 0.04, halfS - 0.04, tall - thick * 0.4, (deep, p, out) => mottled(out, base, p, 0.24, 0.45, seed).multiplyScalar(0.98 - 0.3 * (deep / tall)), (p, out) => mottled(out, base, p, 0.1, 0.6), { square, seed, bulge: Math.min(0.55, big * 0.16), rough: Math.min(0.5, big * 0.16), edge: 0.2, riseX: solid.riseX, riseS: solid.riseS, sides: clamp(Math.round((halfX + halfS) * 4), 20, 64) });
  const inner = part(join([wall, cap]), 'rock');
  inner.position.y = -thick * 0.4;
  const g = group(inner, part(snowCover(halfX + 0.05, halfS + 0.05, seed, { thick, square, lift }), 'snow'));
  if (tall > 1.2 && solid.riseS === 0) g.add(...[fringe(random, halfX, halfS, -thick * 0.8, Math.min(long, tall * 0.4))].filter((each) => each !== null));
  if (big > 1.4 && tall < 16) foot(k, halfX, halfS, -tall + 0.4, 3);
  return g;
};

/** A shelf of rock along a cliff: only its top and the side to the way can be seen. */
const ledge: PieceMaker = snowrock(9, 1.8);

/** A log across the way under its load of snow. */
const snowlog: PieceMaker = (solid, k) => {
  const g = PIECES.log?.(solid, { ...k, grow: () => undefined }) as THREE.Group;
  const { random } = k;
  const across = solid.halfX > solid.halfS;
  const [long, wide] = across ? [solid.halfX, solid.halfS] : [solid.halfS, solid.halfX];
  const pads: THREE.BufferGeometry[] = [];
  for (let t = -long + 0.4; t < long - 0.3; ) {
    const half = random.range(1, 2.2);
    const [x, z] = across ? [t + half, 0] : [0, t + half];
    pads.push(cushion(across ? half : wide * 0.86, across ? wide * 0.86 : half, random, SNOW, { x, z, y: -0.1, thick: random.range(0.13, 0.2), square: 3, lift: (px, pz) => -((across ? pz : px) ** 2) / (wide * 2.6) }));
    t += half * 2 + random.range(-0.1, 0.6);
  }
  g.add(part(join(pads), 'snow'));
  for (let i = 0; i < Math.round(long / 2.4); i++) {
    const t = random.range(-0.95, 0.95) * long;
    const side = random.pick([-1, 1]) * (wide + 0.8);
    k.grow(random.pick([SNOWY.straw, SNOWY.twigs, SNOWY.firC]), across ? [t, k.below + 0.05, side] : [side, k.below + 0.05, t], random.range(0.4, 0.75), white);
  }
  return g;
};

const snowstump: PieceMaker = (solid, k) => {
  const g = PIECES.stump?.(solid, { ...k, grow: () => undefined }) as THREE.Group;
  const r = Math.min(solid.halfS, solid.halfX);
  g.add(part(snowCover(r * 1.05, r * 1.05, k.random.range(0, 40), { thick: 0.4, square: 2.2 }).translate(0, 0.03, 0), 'snow'));
  k.grow(SNOWY.straw, [r * 1.3, k.below + 0.05, r * 0.5], 0.7, white);
  k.grow(SNOWY.twigs, [-r * 1.4, k.below + 0.05, r * 0.2], 0.55, white);
  return g;
};

/** Half logs side by side, snow on them, icicles at the front, boughs of spruce below. */
const platform: PieceMaker = (solid, k) => {
  const { random, season } = k;
  const { halfX, halfS } = solid;
  const lift = slope(solid);
  const wood = tone(season.wood);
  const bark = tone(season.bark);
  const count = Math.max(2, Math.round((halfS * 2) / 0.95));
  const each = (halfS * 2) / count;
  const logs: THREE.BufferGeometry[] = [];
  const tops: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const z = -halfS + (i + 0.5) * each;
    const reach = halfX + random.range(-0.05, 0.16);
    const seed = random.range(0, 40);
    logs.push(bough([[-reach, -0.09 + lift(0, z), z], [0, -0.1 + lift(0, z), z], [reach, -0.09 + lift(0, z), z]], () => each * 0.52, (_t, _a, p, out) => mottled(out, bark, p, 0.2, 0.8, seed), { sides: 9, rows: 5, seed, flat: 0.85 }));
    tops.push(board([0, -0.05 + lift(0, z), z], [reach * 2 - 0.06, 0.1, each * 0.95], mottled(new THREE.Color(), wood, new THREE.Vector3(i * 3.1, seed, z), 0.12, 1), { bevel: 0.04, shift: seed }));
  }
  for (const side of [-1, 1]) logs.push(bough([[side * halfX * 0.6, -0.66, halfS + 0.3], [side * halfX * 0.62, -0.7, 0], [side * halfX * 0.6, -0.64, -halfS - 0.3]], () => 0.2, (_t, _a, p, out) => mottled(out, bark, p), { sides: 7, rows: 5 }));
  const g = group(part(join(logs), 'bark', 'still'), part(join(tops), 'wood'));
  const pads = [cushion(halfX * 0.92, halfS * 0.9, random, SNOW, { y: 0.01, thick: 0.1, square: 4, lift })];
  g.add(part(join(pads), 'snow'));
  const hang = icicles(random, Math.round(halfX * 3), 0.8, (t) => [lerp(-halfX, halfX, t), -0.4, halfS + 0.06]);
  if (hang) g.add(ice(hang));
  for (const side of [-1, 1]) k.grow(SNOWY.bough, [side * halfX * 0.7, -0.5, random.range(-0.4, 0.4) * halfS], [0.46, 0.46, 0.4], { ...white, turn: side * (Math.PI / 2 + random.range(-0.4, 0.4)) });
  return g;
};

const plank: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const wood = tone(k.season.wood);
  const boards = [-1, 0, 1].map((i) => board([(i * halfX * 2) / 3, -0.12, k.random.range(-0.2, 0.2)], [(halfX * 2) / 3 - 0.05, 0.24, halfS * 2 + 0.5], mottled(new THREE.Color(), wood, new THREE.Vector3(i * 5, 1, 2), 0.18), { shift: i * 2, turn: k.random.range(-0.02, 0.02) }));
  return group(part(join(boards), 'wood'), part(cushion(halfX * 0.7, halfS * 0.8, k.random, SNOW, { y: 0, thick: 0.08 }), 'snow'));
};

// ---------------------------------------------------------------------------------------- trees

/** The trunk of a spruce to be climbed: its boughs grow at the sides and behind, so that she can always be seen. */
const spruce: PieceMaker = (solid, k) => {
  const { random } = k;
  const r = solid.halfS;
  const tall = solid.top - Math.min(solid.bottom, solid.top + k.below - 0.6);
  const seed = random.range(0, 50);
  const bark = tone('#7d5c49');
  const body = trunk(r, tall, (deep, _a, p, out) => mottled(out, bark, p, 0.26, 0.8, seed).multiplyScalar(1 - 0.22 * (deep / tall)), { foot: 0.6, footTall: Math.min(2.4, tall * 0.25), furrow: 0.06, furrows: 9, seed, bent: 0.05, sides: clamp(Math.round(r * 16), 14, 40) });
  const g = group(part(body, 'bark', 'still'), part(snowCover(r * 1.04, r * 1.04, seed, { thick: 0.34, square: 2, over: 0.09 }).translate(0, 0.02, 0), 'snow'));
  const stubs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < Math.round(tall / 1.5); i++) {
    const a = random.range(-1.1, 1.1);
    const y = -random.range(0.8, tall - 1);
    const at = (far: number, up: number): Vec => [Math.sin(a) * (r + far), y + up, Math.cos(a) * (r + far)];
    stubs.push(bough([at(-0.1, 0), at(0.2, 0.08), at(random.range(0.3, 0.5), 0.2)], (t) => 0.08 * (1 - 0.6 * t), (_t, _b, p, out) => mottled(out, bark, p), { sides: 5, rows: 4 }));
  }
  if (stubs.length > 0) g.add(part(join(stubs), 'bark', 'still'));
  const count = Math.max(3, Math.round(tall / 1.5));
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    // Behind and at both sides.
    const a = Math.PI + (i % 2 ? 1 : -1) * random.range(0.15, 1.75);
    const size = lerp(0.62, 1.05, t) * clamp(r, 0.85, 1.7);
    k.grow(SNOWY.bough, [Math.sin(a) * r * 0.8, -lerp(1.2, tall * 0.74, t), Math.cos(a) * r * 0.8], size, { ...white, turn: a });
  }
  if (k.below > -30) foot(k, r + 0.4, r + 0.4, -tall + 0.55, 2);
  return g;
};

/** The top of a young spruce, bent under its load: whoever lands on it is thrown up as soon as the snow has gone. The load is named `load`. */
const springy: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const r = Math.min(halfX, halfS);
  const down = Math.min(-k.below, 26);
  const bark = tone('#6e5242');
  const lean = random.pick([-1, 1]) * Math.min(2.4, down * 0.25);
  const g = group(part(bough([[lean, -down - 0.4, -0.6], [lean * 0.9, -down * 0.5, -0.4], [lean * 0.35, -0.9, -0.1], [0, -0.25, 0]], (t) => 0.34 - 0.2 * t, (_t, _a, p, out) => mottled(out, bark, p, 0.24, 1), { sides: 9, rows: 16 }), 'bark', 'still'));
  // A star of boughs, and a soft middle.
  const arms = 8;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2 + 0.2;
    k.grow(SNOWY.bough, [Math.sin(a) * 0.25, -0.18, Math.cos(a) * 0.25], [0.5, 0.5, (r / 5) * 1.06], { ...white, turn: a, tilt: 0 });
  }
  for (let i = 0; i < Math.round(down / 2.6); i++) {
    const a = random.range(0, 6.28);
    const y = -1.6 - i * 2.2;
    if (-y > down - 1) break;
    k.grow(SNOWY.bough, [lean * clamp(-y / down, 0, 1), y, -0.4], 0.4 + 0.05 * i, { ...white, turn: a });
  }
  const pile = part(snowCover(r * 0.74, r * 0.7, random.range(0, 30), { thick: 0.62, square: 2.4, over: 0.12 }).translate(0, 0.32, 0), 'snow');
  pile.name = 'load';
  g.add(pile, part(cushion(r * 0.5, r * 0.46, random, tone('#2f5a48'), { y: -0.08, thick: 0.1 }), 'moss'));
  return g;
};

/** A rope under snow, with small icicles. */
const snowrope: PieceMaker = (solid, k) => {
  const g = PIECES.rope?.(solid, k) as THREE.Group;
  const { random } = k;
  const { halfS, aside, sag, riseS } = solid;
  const at = (t: number): Vec => [(aside / 2) * t, riseS * halfS * t - sag * (1 - t * t) - 0.14, -halfS * t];
  const pads: THREE.BufferGeometry[] = [];
  for (let t = -0.96; t < 0.94; t += random.range(0.05, 0.1) * (12 / halfS)) {
    const [x, y, z] = at(t);
    pads.push(cushion(0.13, random.range(0.25, 0.5), random, SNOW, { x, z, y: y + 0.02, thick: 0.13 }));
  }
  if (pads.length > 0) g.add(part(join(pads), 'snow'));
  const hang = icicles(random, Math.round(halfS * 1.4), 0.5, (t) => {
    const [x, y, z] = at(t * 1.9 - 0.95);
    return [x, y - 0.12, z];
  });
  if (hang) g.add(ice(hang));
  return g;
};

// ------------------------------------------------------------------------------------------ ice

/** A level piece of ice with an uneven outline. `white` in its middle: snow lies on it. */
function slab(halfX: number, halfS: number, tall: number, seed: number, o: { middle: number; rim: number; square?: number; ragged?: number; light?: number }): THREE.BufferGeometry {
  const { middle, rim, square = 4, ragged = 0.1, light = 0.85 } = o;
  const sides = clamp(Math.round((halfX + halfS) * 4), 20, 72);
  const rings = [[0.001, 0], [0.5, 0], [0.84, 0], [0.96, -0.02], [1, -0.12], [0.99, -0.6], [0.9, -1]] as const;
  return skin(rings.length, sides, (i, k, out) => {
    const a = (k / sides) * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const [share, deep] = rings[i] as readonly [number, number];
    const wild = 1 + ragged * fbm(cos * 2.4 + seed, i > 4 ? i * 0.4 : 0, sin * 2.4, 3);
    const r = border(halfX, halfS, cos, sin, square) * share * wild;
    out.set(cos * r, Math.max(deep * tall, i < 5 ? -0.14 : -tall), sin * r);
  }, (i, _k, _p, out) => frost(out, i < 2 ? middle : i < 4 ? lerp(middle, rim, i - 2) : 0, i < 6 ? 1 : 0.55, i < 4 ? 0.06 : i < 6 ? light : 0.3));
}

/** A frozen puddle on the way. */
const puddle: PieceMaker = (solid, k) => group(ice(slab(solid.halfX, solid.halfS, 0.3, k.random.range(0, 50), { middle: 0, rim: 0.95, square: 3, ragged: 0.16 })));

/** A floe: thick, with snow on it. */
const floe: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const g = group(ice(slab(halfX, halfS, solid.top - solid.bottom, random.range(0, 50), { middle: 0.75, rim: 0.2, square: 3.4, ragged: 0.13 })));
  g.add(part(join([0, 1].map((i) => cushion(halfX * random.range(0.25, 0.42), halfS * random.range(0.2, 0.36), random, SNOW, { y: 0.01, thick: 0.1, x: (i - 0.5) * halfX, z: random.range(-0.4, 0.4) * halfS }))), 'snow'));
  return g;
};

/** Thin ice. When she has stepped on it cracks run through it: the part named `cracks` is shown then. */
const thinice: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const seed = random.range(0, 50);
  const g = group(ice(slab(halfX, halfS, 0.34, seed, { middle: 0.02, rim: 0.4, square: 6, ragged: 0.07, light: 1 })));
  const lines: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + random.range(-0.2, 0.2);
    const r = border(halfX, halfS, Math.cos(a), Math.sin(a), 6) * 0.97;
    const points: Vec[] = [0.02, 0.3, 0.6, 1].map((t, n) => [Math.cos(a + (n % 2 ? 0.16 : -0.1) * (1 - t)) * r * t, 0.015, Math.sin(a + (n % 2 ? 0.16 : -0.1) * (1 - t)) * r * t]);
    lines.push(bough(points, (t) => 0.07 * (1 - 0.6 * t), (_t, _a, _p, out) => out.copy(tone('#0d3f70')), { sides: 3, rows: 8, rough: 0, flat: 0.7 }));
  }
  const cracks = part(join(lines), 'cloth');
  cracks.name = 'cracks';
  cracks.visible = false;
  g.add(cracks);
  return g;
};

let foamed: THREE.ShaderMaterial | null = null;
/** Ice of a waterfall: full of air, and therefore lighter than that of a lake. */
const pipesOfIce = (): THREE.ShaderMaterial => (foamed ??= iceMaterial({ clear: true, dust: 0.3, skates: 0, deep: '#2f7cbc', shallow: '#a9e4f4' }));

/** A frozen waterfall: pipes of ice side by side, white where the water has foamed, with rock at both ends and snow on top. */
const icefall: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = Math.max(solid.top - solid.bottom, -k.below + 0.5);
  const pipes: THREE.BufferGeometry[] = [];
  for (let x = -halfX + 0.3; x < halfX; ) {
    const r = random.range(0.5, 1.05);
    const seed = random.range(0, 60);
    const back = random.range(0, 0.5);
    const begins = random.next() < 0.25 ? random.range(0.5, tall * 0.4) : 0.1;
    const rows = Math.round((tall - begins) / 0.9) + 3;
    const points: Vec[] = Array.from({ length: 6 }, (_, i): Vec => {
      const t = i / 5;
      return [x + r * 0.7 + Math.sin(t * 5 + seed) * 0.16, -lerp(begins, tall + 0.3, t), halfS - r - back + 0.08 + 0.12 * Math.sin(t * 9 + seed)];
    });
    pipes.push(bough(points, (t) => r * (0.72 + 0.34 * t ** 0.6 + 0.12 * Math.sin(t * tall * 1.1 + seed) + (t > 0.93 ? (t - 0.93) * 6 : 0)), (t, a, p, out) => {
      const foam = fbm(p.x * 0.5, p.y * 0.22, seed, 3);
      frost(out, clamp(0.12 + foam * 1.5 + (t > 0.92 ? 0.6 : 0) + (t < 0.05 ? 0.5 : 0), 0, 0.95), 0.62 + 0.38 * clamp(Math.sin(a + Math.PI / 2) * 0.5 + 0.6, 0, 1), 0.35 + 0.4 * Math.max(0, fbm(p.x * 0.4, p.y * 0.3, 7, 2)));
    }, { sides: 10, rows, rough: 0.12, seed }));
    x += r * random.range(1.05, 1.45);
  }
  const g = group(ice(join(pipes), pipesOfIce()));
  const hang = icicles(random, Math.round(halfX * 3), 2.6, (t) => [lerp(-halfX, halfX, t), -0.45, halfS - 0.1]);
  if (hang) g.add(ice(hang));
  g.add(part(snowCover(halfX + 0.1, halfS + 0.05, random.range(0, 40), { thick: 0.7, square: 9, over: 0.1 }), 'snow'));
  // Behind the pipes there is rock, and it frames them at both ends.
  const base = tone(k.season.rock);
  const rocks = [-1, 1].flatMap((side) => [0, 1, 2].map((i) => {
    const [wall, cap] = boulder(random.range(1.6, 2.4), random.range(1.6, 2.4), tall - i * tall * 0.24, (deep, p, out) => mottled(out, base, p, 0.24, 0.4, i).multiplyScalar(1 - 0.25 * (deep / tall)), (p, out) => mottled(out, base, p, 0.15, 0.6), { square: 3, seed: i * 7 + side, bulge: 0.6, rough: 0.5, edge: 0.5, sides: 18 });
    return join([wall, cap]).translate(side * (halfX + 0.6 + i * 1.5), -i * tall * 0.24 - 0.3, halfS - 1.4 + i * 0.5);
  }));
  const backing = board([0, -tall / 2 - 0.4, -0.3], [halfX * 2, tall, halfS * 2 - 1.2], tone('#7d93bc'));
  g.add(part(join([...rocks, backing]), 'rock'));
  return g;
};

// ----------------------------------------------------------------------------------------- snow

/** A heap or a wall of snow with a level top. */
const heap = (o: { square: number; bulge: number; edge: number }): PieceMaker => (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = Math.max(solid.top - solid.bottom, 0.8);
  const big = Math.min(halfX, halfS);
  const [wall, cap] = boulder(halfX, halfS, tall, (deep, p, out) => mottled(out, SNOW, p, 0.05, 0.7).lerp(BLUE, clamp((deep / tall) * 0.7, 0, 0.7)), (p, out) => mottled(out, SNOW, p, 0.03, 1), { square: o.square, bulge: big * o.bulge, rough: big * 0.12, edge: Math.min(o.edge, big * 0.6), seed: random.range(0, 50), sides: clamp(Math.round((halfX + halfS) * 4), 22, 60) });
  const g = group(part(join([wall, cap]), 'snow'));
  if (big > 1) foot(k, halfX, halfS, -tall + 0.3, 1);
  return g;
};

/** A bridge of frozen snow: it crumbles when somebody runs over it. */
const snowbridge: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const seed = random.range(0, 50);
  const g = group(part(snowCover(halfX, halfS, seed, { thick: 1, square: 5, over: 0.1 }), 'snow'));
  const under = skin(4, 26, (i, n, out) => {
    const a = (n / 26) * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const r = border(halfX, halfS, cos, sin, 5) * ([0.95, 0.8, 0.45, 0.001][i] as number);
    out.set(cos * r, -[0.75, 1.15, 1.45, 1.5][i]! + 0.3 * fbm(cos * 2 + seed, i, sin * 2, 2), sin * r);
  }, (i, _n, _p, out) => out.copy(DEEP).multiplyScalar(1 - i * 0.12));
  g.add(part(under, 'snow'));
  const hang = icicles(random, Math.round(halfX * 5), 1, (t) => [lerp(-halfX, halfX, t) * 0.9, -0.8, halfS * 0.9]);
  if (hang) g.add(ice(hang));
  return g;
};

/** Boards on a heap of snow that lead up, with a little flag on each side of the edge. */
const ramp: PieceMaker = (solid, k) => {
  const { random, season } = k;
  const { halfX, halfS, riseS } = solid;
  const lift = (z: number): number => -riseS * z;
  const count = Math.max(3, Math.round((halfS * 2) / 0.62));
  const boards = Array.from({ length: count }, (_, i) => {
    const z = halfS - ((i + 0.5) * halfS * 2) / count;
    return board([random.range(-0.06, 0.06), lift(z) - 0.08, z], [halfX * 2 - 0.3 + random.range(-0.14, 0.14), 0.16, (halfS * 2) / count - 0.05], mottled(new THREE.Color(), tone(season.wood), new THREE.Vector3(i * 3.7, 0, 1), 0.18), { tilt: Math.atan(riseS), shift: i * 1.9 });
  });
  const wedge = skin(4, 30, (i, n, out) => {
    const a = (n / 30) * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const r = border(halfX, halfS, cos, sin, 7) * ([1, 1.05, 1.16, 1.34][i] as number);
    const z = clamp(sin * r, -halfS, halfS);
    const top = lift(z) - 0.17;
    const low = Math.min(-halfS * riseS - 0.4, top);
    out.set(cos * r, lerp(top, low, [0, 0.12, 0.55, 1][i] as number), sin * r);
  }, (i, _n, p, out) => mottled(out, i < 2 ? SNOW : BLUE, p, 0.05, 1));
  return group(part(join(boards), 'wood'), part(wedge, 'snow'));
};

const rampEdge: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const { season } = k;
  const tall = solid.top - solid.bottom;
  const g = group(
    part(join([board([0, -0.1, 0], [halfX * 2, 0.2, halfS * 2], tone(season.wood)), board([0, -tall * 0.5 - 0.1, -halfS + 0.1], [halfX * 2 - 0.4, tall - 0.2, 0.16], tone('#8a6644'))]), 'wood'),
    part(board([0, 0.015, -halfS + 0.2], [halfX * 2 - 0.2, 0.05, 0.26], tone('#e2432e')), 'cloth'),
  );
  const cloth: THREE.BufferGeometry[] = [];
  const poles: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * (halfX + 0.35);
    poles.push(bough([[x, -tall, 0], [x, 0.7, 0], [x + side * 0.05, 2.2, 0]], () => 0.06, (t, _a, _p, out) => out.copy(tone(Math.floor(t * 7) % 2 ? '#e2432e' : '#fff6e6')), { sides: 6, rows: 15, rough: 0 }));
    cloth.push(skin(4, 6, (i, n, out) => out.set(x + side * (0.06 + n * 0.16), 2.12 - i * 0.2 - n * 0.035 * i, Math.sin(n * 0.9 + side) * 0.1), (_i, n, _p, out) => out.copy(tone(n > 1 && n < 4 ? '#ffc21a' : '#e2432e')), true));
  }
  g.add(part(join(poles), 'skin'), part(join(cloth), 'cloth'));
  return g;
};

// ---------------------------------------------------------------------------------- made by somebody

/** A snowman. Some of them look a little like a hunter. */
const snowman: PieceMaker = (solid, k) => {
  const { random } = k;
  const tall = solid.top - Math.max(solid.bottom, solid.top + k.below - 0.2);
  const hunter = random.next() < 0.6;
  const ball = (y: number, r: number, seed: number): THREE.BufferGeometry => turned([random.range(-0.05, 0.05), y, 0], [[-r, 0.02], [-r * 0.85, r * 0.56], [-r * 0.4, r * 0.95], [r * 0.1, r], [r * 0.55, r * 0.82], [r * 0.88, r * 0.42], [r, 0.02]], (i, _a, p, out) => mottled(out, i < 2 ? BLUE : SNOW, p, 0.05, 1.4), { sides: 18, wobble: 0.09, seed });
  const head = -0.62;
  const body = part(join([ball(-tall + 0.86, 1.04, 1), ball(-tall + 2.02, 0.76, 5), ball(head, 0.56, 9)]), 'snow');
  const black = tone('#2a2226');
  const dot = (x: number, y: number, z: number, r: number, c = black): THREE.BufferGeometry => turned([x, y, z], [[-r, 0.01], [0, r], [r, 0.01]], (_i, _a, _p, out) => out.copy(c), { sides: 7 });
  const coal = [dot(-0.2, head + 0.12, 0.5, 0.075), dot(0.2, head + 0.12, 0.5, 0.075), ...[0, 1, 2].map((i) => dot(0, -tall + 2.4 - i * 0.34, 0.68 + (i === 1 ? 0.06 : 0), 0.08))];
  const carrot = bough([[0, head, 0.5], [0.02, head - 0.02, 0.8], [0.05, head - 0.02, 1.12]], (t) => 0.1 * (1 - 0.9 * t), (_t, _a, _p, out) => out.copy(tone('#f0802a')), { sides: 7, rows: 7 });
  const twig = (points: readonly Vec[], r = 0.045): THREE.BufferGeometry => bough(points, (t) => r * (1 - 0.5 * t), (_t, _a, p, out) => mottled(out, tone('#5f4432'), p), { sides: 5, rows: 7 });
  const twigs = [-1, 1].flatMap((side) => [twig([[side * 0.6, -tall + 2.2, 0.1], [side * 1.1, -tall + 2.45, 0.2], [side * 1.5, -tall + 2.9, 0.15]]), twig([[side * 1.3, -tall + 2.65, 0.18], [side * 1.6, -tall + 2.62, 0.3]], 0.03)]);
  // The moustache of the greatest hunter in the world.
  if (hunter) for (const side of [-1, 1]) twigs.push(twig([[side * 0.04, head - 0.16, 0.56], [side * 0.3, head - 0.22, 0.52], [side * 0.55, head - 0.02, 0.4]], 0.06));
  const g = group(body);
  const color = hunter ? tone('#6b7440') : tone(random.pick(['#8d99ae', '#a8574a', '#46608f']));
  const hat = turned([0, -0.24, -0.02], hunter ? [[-0.03, 0.02], [-0.02, 0.62], [0.04, 0.64], [0.07, 0.4], [0.2, 0.36], [0.25, 0.1], [0.26, 0.01]] : [[-0.02, 0.02], [0, 0.44], [0.2, 0.4], [0.24, 0.37], [0.25, 0.01]], (i, _a, p, out) => mottled(out, color, p, 0.12, 2).multiplyScalar(i > 2 ? 1.1 : 0.9), { sides: 16, wobble: 0.05 });
  const wear: THREE.BufferGeometry[] = [hat];
  if (hunter) wear.push(skin(3, 5, (i, n, out) => out.set(0.34 + n * 0.02, -0.12 + n * 0.17, -0.1 - n * 0.06 + (i - 1) * 0.07 * (1 - Math.abs(n - 2) * 0.3)), (_i, n, _p, out) => out.copy(tone('#d8343a')).multiplyScalar(0.8 + n * 0.08), true));
  else wear.push(turned([0, -tall + 2.62, 0], [[-0.1, 0.5], [0, 0.62], [0.12, 0.5]], (_i, a, _p, out) => out.copy(tone(Math.sin(a * 9) > 0 ? '#c8443a' : '#f2e4c8')), { sides: 24 }));
  g.add(part(join([...coal, carrot, ...twigs, ...wear]), 'cloth'));
  g.rotation.y = random.range(-0.5, 0.5);
  return group(g);
};

/** An old wooden bridge high above: its railings lead to the right and to the left. */
const footbridge: PieceMaker = (solid, k) => {
  const { random, season } = k;
  const { halfX, halfS } = solid;
  const wood = tone(season.wood);
  const dark = tone('#6d5038');
  const planks: THREE.BufferGeometry[] = [];
  for (let x = -halfX - 1; x < halfX + 1; x += 0.72) planks.push(board([x, -0.1 + (random.next() < 0.5 ? 0.02 : -0.02), 0], [0.66, 0.18, halfS * 2 + random.range(-0.2, 0.2)], mottled(new THREE.Color(), wood, new THREE.Vector3(x, 3, 0), 0.22), { shift: x * 1.3, turn: random.range(-0.02, 0.02) }));
  const beams: THREE.BufferGeometry[] = [];
  const snow: THREE.BufferGeometry[] = [];
  const line = (y: number, z: number, r: number, over = 1.5): void => {
    beams.push(bough([-1, -0.5, 0, 0.5, 1].map((t): Vec => [t * (halfX + over), y, z]), () => r, (_t, _a, p, out) => mottled(out, dark, p, 0.2, 0.8), { sides: 8, rows: 16, rough: 0.05 }));
  };
  for (const side of [-1, 1]) {
    line(-0.42, side * halfS * 0.72, 0.26);
    line(1.25, side * (halfS - 0.1), 0.11, 0.4);
    line(0.66, side * (halfS - 0.1), 0.08, 0.4);
    for (let x = -halfX; x <= halfX + 0.1; x += (halfX * 2) / 7) {
      beams.push(board([x, 0.52, side * (halfS - 0.1)], [0.22, 1.6, 0.2], dark, { bevel: 0.04, roll: random.range(-0.03, 0.03) }));
      snow.push(cushion(0.2, 0.2, random, SNOW, { x, z: side * (halfS - 0.1), y: 1.34, thick: 0.2 }));
    }
    for (let x = -halfX; x < halfX; x += random.range(1.2, 2.4)) snow.push(cushion(random.range(0.5, 1.1), 0.13, random, SNOW, { x, z: side * (halfS - 0.1), y: 1.34, thick: 0.13 }));
  }
  // Struts to the rocks on both sides.
  for (const side of [-1, 1]) for (const z of [-1, 1]) beams.push(bough([[side * (halfX + 1), -6.5, z * halfS * 0.6], [side * halfX * 0.72, -3.4, z * halfS * 0.66], [side * halfX * 0.42, -0.6, z * halfS * 0.7]], () => 0.2, (_t, _a, p, out) => mottled(out, dark, p), { sides: 7, rows: 6 }));
  snow.push(cushion(halfX * 0.98, halfS * 0.62, random, SNOW, { y: 0, thick: 0.09, square: 6 }));
  const g = group(part(join(planks), 'wood'), part(join(beams), 'wood'), part(join(snow), 'snow'));
  const hang = icicles(random, Math.round(halfX * 2.4), 2, (t) => [lerp(-halfX, halfX, t), -0.55, halfS * 0.75]);
  if (hang) g.add(ice(hang));
  return g;
};

/** Looks for a round in the snow. Those of the forest that are named here are replaced by their winter dress. */
export const WINTER_PIECES: Readonly<Record<string, PieceMaker>> = {
  rock: snowrock(4),
  stone: snowrock(3, 0.7),
  log: snowlog,
  stump: snowstump,
  branch: platform,
  plank,
  ledge,
  spruce,
  bough: springy,
  twigs: snowrope,
  ice: puddle,
  floe,
  thinice,
  icefall,
  drift: heap({ square: 4, bulge: 0.18, edge: 0.7 }),
  heap: heap({ square: 2.6, bulge: 0.3, edge: 1 }),
  snowbridge,
  ramp,
  'ramp-edge': rampEdge,
  snowman,
  bridge: footbridge,
};
