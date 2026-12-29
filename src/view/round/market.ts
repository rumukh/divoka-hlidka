import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { type Mesher, type Point, type Tone, tones } from '../mesher';
import { type Bench, block, circle, forge, plate, sag } from '../scenes/town-kit';
import { mottled } from './shapes';

/**
 * What is sold at a market of world 2, and what it lies in: fruit, cheese, bread, honey, flowers, crates, baskets, barrels and whole stalls.
 * Goods are parts for a model (`Bench`); what has `assets` as its first argument is a finished model for `put`. Everything looks towards +Z.
 */

const TAU = Math.PI * 2;
export const PLANK = tones('#a9764a', '#bd8a5a', '#966640', '#c99a68');
export const CREAM = new THREE.Color('#f8ecd4');
const DARK = new THREE.Color('#3a3034');
const STRAW = tones('#d2a45c', '#b98844', '#e2bc78');
const GREEN = tones('#4c6e2c', '#64843a', '#3e5e2a', '#76923e');
const GOLD = new THREE.Color('#e0ac48');

/** Cloth of the awnings: a strong colour and cream. */
export const STRIPES: Readonly<Record<string, readonly [string, string]>> = { red: ['#cf2f38', '#fbeed6'], blue: ['#3561b8', '#f8eedb'], amber: ['#e8952a', '#fcefd6'], green: ['#3c8f62', '#f8eedb'], wine: ['#8f2f58', '#fae2da'] };

// --------------------------------------------------------------------------------------- goods

export function apple(m: Mesher, x: number, y: number, z: number, r: number, tone: Tone): void {
  m.lathe([x, y, z], [0, 1, 0], [[0.06 * r, 0.001], [0, r * 0.42], [r * 0.34, r * 0.86], [r * 0.95, r], [r * 1.5, r * 0.78], [r * 1.76, r * 0.36], [r * 1.62, 0.001]], 9, (t) => (t > 0.7 ? mix.copy(tone).lerp(YELLOW, 0.35) : tone));
  m.tube([[x, y + r * 1.6, z], [x + r * 0.12, y + r * 2.05, z]], r * 0.07, 4, PLANK[2] as Tone);
}
const YELLOW = new THREE.Color('#ffd25a');
const mix = new THREE.Color();

/** A pumpkin with ribs, standing on `y`. */
export function pumpkin(m: Mesher, x: number, y: number, z: number, r: number, tone: Tone, flat = 0.78): void {
  const h = r * 2 * flat;
  const [rows, ribs] = [8, 9];
  const sides = ribs * 3;
  const first = m.size;
  for (let i = 0; i <= rows; i++) {
    const a = (i / rows) * Math.PI;
    const [cos, sin] = [Math.cos(a), Math.sin(a) ** 0.72];
    for (let k = 0; k <= sides; k++) {
      // Round between two grooves, which are darker.
      const b = (k / sides) * TAU;
      const groove = k % 3 === 0 ? 1 : 0;
      const wide = r * sin * (1 - 0.11 * groove);
      const lean = [0, 0.5, -0.5][k % 3] as number;
      const [nx, nz] = [Math.cos(b - lean), Math.sin(b - lean)];
      m.vertex(x + Math.cos(b) * wide, y + h * (0.5 - 0.5 * cos) - (i === rows ? h * 0.1 : 0) - groove * h * 0.05 * Math.max(0, -cos), z + Math.sin(b) * wide, nx * sin, -cos * 0.9, nz * sin, 0, 0, tone, (0.74 + 0.36 * (i / rows)) * (groove ? 0.7 : 1.06));
    }
  }
  const step = sides + 1;
  for (let i = 0; i < rows; i++) for (let k = 0; k < sides; k++) {
    const q = first + i * step + k;
    m.triangle(q, q + step, q + 1);
    m.triangle(q + 1, q + step, q + step + 1);
  }
  m.tube([[x, y + h * 0.84, z], [x + r * 0.05, y + h * 1.02, z], [x + r * 0.24, y + h * 1.2, z + r * 0.05]], (t) => r * (0.15 - 0.06 * t), 6, STALK);
}
const STALK = new THREE.Color('#7f8a48');
export const PUMPKINS = tones('#ee7f1e', '#f59a30', '#d9641c', '#e8b04a', '#6f8a4a');

/** A wheel of cheese on its side. `cut`: a wedge is missing. */
export function cheese(m: Mesher, x: number, y: number, z: number, r: number, h: number, tone: Tone, sides = 18): void {
  const e = Math.min(h, r) * 0.2;
  m.lathe([x, y, z], [0, 1, 0], [[0, 0.001], [0.001, r - e], [e, r], [h - e, r], [h, r - e], [h + 0.001, 0.001]], sides, (_t, i) => mix.copy(tone).multiplyScalar(i === 2 || i === 3 ? 0.92 : 1.06));
}
export const CHEESES = tones('#f5cf62', '#f0dca0', '#e8a93c', '#d8743a', '#f7e8c0');

export function loaf(m: Mesher, x: number, y: number, z: number, long: number, tone: Tone, turn = 0): void {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  m.tube(Array.from({ length: 6 }, (_, i): Point => { const t = i / 5 - 0.5; return [x + c * long * t, y + long * 0.2, z + s * long * t]; }), (t) => long * 0.24 * Math.sin(Math.PI * (0.1 + 0.8 * t)) ** 0.6, 8, tone);
  for (const k of [-0.22, 0, 0.22]) m.tube([[x + c * long * k - s * long * 0.13, y + long * 0.43, z + s * long * k + c * long * 0.13], [x + c * long * (k + 0.06) + s * long * 0.13, y + long * 0.43, z + s * long * (k + 0.06) - c * long * 0.13]], long * 0.022, 4, CREAM);
}
export const BREADS = tones('#b8702e', '#c98542', '#9c5a26', '#d69a52');

export function pretzel(m: Mesher, x: number, y: number, z: number, r: number, tone: Tone): void {
  const points: Point[] = Array.from({ length: 27 }, (_, i): Point => {
    const t = (i / 26) * 2 - 1;
    const a = t * Math.PI * 1.34;
    const k = Math.abs(t) > 0.74 ? 1 - (Math.abs(t) - 0.74) * 1.9 : 1;
    return [x + Math.sin(a) * r * k, y - Math.cos(a) * r * 0.82 * k + r * 0.12, z + (Math.abs(t) > 0.7 ? 0.1 * r : 0)];
  });
  m.tube(points, (t) => r * (0.17 - 0.07 * Math.abs(t * 2 - 1)), 6, tone);
}

/** A gingerbread heart with icing. */
export function heart(m: Mesher, x: number, y: number, z: number, r: number, tone: Tone, icing: Tone = CREAM): void {
  const at = (k: number, i: number, n: number): [number, number] => {
    const a = (i / n) * TAU;
    return [x + k * r * 0.0625 * -16 * Math.sin(a) ** 3, y + k * r * 0.0625 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))];
  };
  plate(m, Array.from({ length: 20 }, (_, i) => at(1, i, 20)), z, 0.16 * r, tone);
  m.tube(Array.from({ length: 20 }, (_, i): Point => [...at(0.84, i, 20), z + 0.02 * r]), 0.045 * r, 4, icing, { closed: true });
  plate(m, Array.from({ length: 12 }, (_, i) => at(0.34, i, 12)), z + 0.05 * r, 0.05 * r, icing);
}
export const GINGER = tones('#9a4f24', '#b0602c', '#86401e');

/** A jar of honey with a cloth over its lid. */
export function honey(m: Mesher, x: number, y: number, z: number, r: number, cloth: Tone): void {
  m.lathe([x, y, z], [0, 1, 0], [[0, 0.001], [0.001, r * 0.9], [r * 0.14, r], [r * 1.5, r], [r * 1.74, r * 0.8]], 14, (t) => mix.copy(HONEY).multiplyScalar(0.7 + 0.6 * t));
  m.lathe([x, y + r * 1.66, z], [0, 1, 0], [[0, r * 1.12], [r * 0.1, r * 0.98], [r * 0.3, r * 0.9], [r * 0.36, r * 0.8], [r * 0.37, 0.001]], 14, cloth, (t, a) => 1 + (1 - t) * 0.07 * Math.sin(a * 7));
  plate(m, circle(x, y + r * 0.8, r * 0.5, 12).map(([a, b]) => [a, b] as const), z + r * 0.98, r * 0.1, CREAM);
}
const HONEY = new THREE.Color('#e08a1c');

// -------------------------------------------------------------------------------------- flowers

/** Colours of flowers that go together. */
export const BLOOMS: readonly (readonly Tone[])[] = [tones('#e0408c', '#ff8ac0', '#c82f74'), tones('#fff6ee', '#ffe9f2', '#ffffff'), tones('#7a4fd0', '#9d7cf0', '#5f3cb0'), tones('#ffc628', '#ffdf70', '#f5a614'), tones('#f0532e', '#ff8a4a', '#d6362a')];

/** One flower that looks along `n`. Only a handful of triangles, so that there can be hundreds. */
function bloom(m: Mesher, at: Point, n: THREE.Vector3, r: number, tone: Tone, random: Random): void {
  u.set(n.y, -n.x, 0.3 * n.z + 0.01).cross(n).normalize();
  w.crossVectors(n, u);
  const petals = 7;
  const spin = random.range(0, 3);
  const middle = m.vertex(at[0] + n.x * r * 0.12, at[1] + n.y * r * 0.12, at[2] + n.z * r * 0.12, n.x, n.y, n.z, 0, 0, tone, 0.8);
  // Each petal is narrow at the heart and round at its end.
  const rim = Array.from({ length: petals * 3 }, (_, i) => {
    const part = i % 3;
    const a = spin + ((Math.floor(i / 3) + ([0, 0.26, 0.74][part] as number)) / petals) * TAU;
    const far = r * (part ? 1 : 0.46);
    const [c, s] = [Math.cos(a) * far, Math.sin(a) * far];
    return m.vertex(at[0] + u.x * c + w.x * s, at[1] + u.y * c + w.y * s, at[2] + u.z * c + w.z * s, n.x * 0.8 + (u.x * c + w.x * s) / r / 2, n.y * 0.8 + (u.y * c + w.y * s) / r / 2, n.z * 0.8 + (u.z * c + w.z * s) / r / 2, 0, 0, tone, part ? 1.08 : 0.72);
  });
  rim.forEach((v, i) => m.triangle(middle, v, rim[(i + 1) % rim.length] as number));
  const top = m.vertex(at[0] + n.x * r * 0.34, at[1] + n.y * r * 0.34, at[2] + n.z * r * 0.34, n.x, n.y, n.z, 0, 0, HEART, 1.1);
  const ring = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * TAU;
    return m.vertex(at[0] + n.x * r * 0.14 + (u.x * Math.cos(a) + w.x * Math.sin(a)) * r * 0.3, at[1] + n.y * r * 0.14 + (u.y * Math.cos(a) + w.y * Math.sin(a)) * r * 0.3, at[2] + n.z * r * 0.14 + (u.z * Math.cos(a) + w.z * Math.sin(a)) * r * 0.3, n.x, n.y, n.z, 0, 0, HEART, 0.8);
  });
  ring.forEach((v, i) => m.triangle(top, v, ring[(i + 1) % 5] as number));
}
const HEART = new THREE.Color('#f8b820');
const u = new THREE.Vector3();
const w = new THREE.Vector3();
const n = new THREE.Vector3();

/** A leaf: two triangles with a fold. */
function leaf(m: Mesher, at: Point, out: THREE.Vector3, long: number, tone: Tone): void {
  w.set(-out.z, 0, out.x);
  if (w.lengthSq() < 1e-4) w.set(1, 0, 0);
  w.normalize().multiplyScalar(long * 0.3);
  const tip: Point = [at[0] + out.x * long, at[1] + out.y * long, at[2] + out.z * long];
  const mid: Point = [at[0] + out.x * long * 0.5, at[1] + out.y * long * 0.5 + long * 0.06, at[2] + out.z * long * 0.5];
  const up = 0.75;
  const a = m.vertex(...at, out.x * 0.4, up, out.z * 0.4, 0, 0, tone, 0.6);
  const b = m.vertex(mid[0] + w.x, mid[1], mid[2] + w.z, out.x * 0.4 + w.x, up, out.z * 0.4 + w.z, 0, 0, tone, 1);
  const c = m.vertex(...tip, out.x * 0.5, up, out.z * 0.5, 0, 0, tone, 1.15);
  const d = m.vertex(mid[0] - w.x, mid[1], mid[2] - w.z, out.x * 0.4 - w.x, up, out.z * 0.4 - w.z, 0, 0, tone, 0.9);
  m.triangle(a, b, c);
  m.triangle(a, c, d);
}

/** A round bunch of flowers over (x, y, z), in the material `petal`. */
export function bunch(bench: Bench, x: number, y: number, z: number, r: number, colors: readonly Tone[], random: Random, count = 14, high = 0.8): void {
  const m = bench('petal');
  for (let i = 0; i < count * 1.6; i++) {
    const a = i * 2.4 + random.range(-0.3, 0.3);
    const up = random.range(-0.15, 0.75);
    n.set(Math.cos(a) * Math.sqrt(1 - up * up), up, Math.sin(a) * Math.sqrt(1 - up * up));
    leaf(m, [x + n.x * r * 0.35, y + n.y * r * 0.3, z + n.z * r * 0.35], n, r * random.range(0.6, 0.9), GREEN[i % 4] as Tone);
  }
  for (let i = 0; i < count; i++) {
    const a = i * 2.4;
    const share = Math.sqrt((i + 0.4) / count);
    const tilt = share * 1.25;
    n.set(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)).normalize();
    const far = r * random.range(0.88, 1.08);
    bloom(m, [x + n.x * far, y + n.y * far * high, z + n.z * far], n, r * random.range(0.24, 0.34), random.pick(colors), random);
  }
}

/** Pots, buckets, baskets and boxes full of flowers, about 1.6 high. `kind`: 0 to 9. */
export const POTS = 10;
export function flowerPot(assets: Assets, kind: number): string {
  return forge(assets, `market_pot_${kind}`, (bench) => {
    const random = new Random(`pot${kind}`);
    const colors = BLOOMS[kind % BLOOMS.length] as readonly Tone[];
    const other = BLOOMS[(kind + 2) % BLOOMS.length] as readonly Tone[];
    switch (kind % 4) {
      case 0:
        bench('plaster').lathe([0, 0, 0], [0, 1, 0], [[0, 0.34], [0.56, 0.47], [0.58, 0.54], [0.72, 0.55], [0.73, 0.44], [0.6, 0.001]], 14, CLAY);
        bunch(bench, 0, 0.76, 0, 0.7, colors, random, 16);
        break;
      case 1:
        bench('metal').lathe([0, 0, 0], [0, 1, 0], [[0, 0.36], [0.8, 0.5], [0.82, 0.55], [0.86, 0.5], [0.7, 0.001]], 14, ZINC);
        bunch(bench, 0, 0.95, 0, 0.72, [...colors, ...other], random, 18, 0.95);
        break;
      case 2:
        basket(bench, 0, 0, 0, 0.6, 0.6);
        bunch(bench, 0, 0.62, 0, 0.78, colors, random, 18, 0.7);
        break;
      default:
        crate(bench, 0, 0, 0, 1.7, 0.6, 0.9, kind);
        bunch(bench, -0.42, 0.62, 0, 0.52, colors, random, 11);
        bunch(bench, 0.42, 0.62, 0.02, 0.52, other, random, 11);
    }
  });
}
const CLAY = new THREE.Color('#c8683c');
const ZINC = new THREE.Color('#aab4be');

/** A long box of flowers for a window or a railing, 2.4 wide; its back is at z = 0. */
export function windowBox(assets: Assets, kind: number): string {
  return forge(assets, `market_box_${kind}`, (bench) => {
    const random = new Random(`box${kind}`);
    block(bench('wood'), 0, 0, 0.3, 2.3, 0.42, 0.5, PLANK[2] as Tone, 0.06);
    const colors = BLOOMS[[4, 0, 1, 3][kind % 4] as number] as readonly Tone[];
    for (let i = 0; i < 4; i++) bunch(bench, -0.84 + i * 0.56, 0.36, 0.34, random.range(0.36, 0.46), i % 2 && kind % 2 ? (BLOOMS[1] as readonly Tone[]) : colors, random, 7);
    // Some hang over its edge.
    for (let i = 0; i < 9; i++) leaf(bench('petal'), [-1 + i * 0.25, 0.4, 0.5], n.set(random.range(-0.3, 0.3), -0.8, 0.45).normalize(), random.range(0.3, 0.6), GREEN[i % 4] as Tone);
  });
}

// ----------------------------------------------------------------------------- what goods lie in

/** A crate of slats, open above. */
export function crate(bench: Bench, x: number, y: number, z: number, wide: number, tall: number, deep: number, seed = 0): void {
  const m = bench('wood');
  const n = Math.max(1, Math.round(tall / 0.42));
  const h = tall / n;
  for (let k = 0; k < n; k++) {
    for (const side of [-1, 1]) {
      block(m, x, y + k * h + 0.02, z + side * (deep / 2 - 0.04), wide, h - 0.07, 0.09, PLANK[(k + seed + (side > 0 ? 1 : 0)) % 4] as Tone, 0.02, k + seed);
      m.beam([x + side * (wide / 2 - 0.04), y + (k + 0.5) * h - 0.02, z - deep / 2 + 0.05], [x + side * (wide / 2 - 0.04), y + (k + 0.5) * h - 0.02, z + deep / 2 - 0.05], 0.09, h - 0.07, PLANK[(k + seed + 2) % 4] as Tone, 0.02, k);
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) block(m, x + sx * (wide / 2 - 0.1), y, z + sz * (deep / 2 - 0.11), 0.14, tall + 0.04, 0.14, PLANK[2] as Tone, 0.02, seed);
  block(m, x, y + 0.03, z, wide - 0.12, 0.06, deep - 0.12, PLANK[2] as Tone, 0.01);
}

/** A basket of willow. */
export function basket(bench: Bench, x: number, y: number, z: number, r: number, h: number, handle = false): void {
  const m = bench('wood');
  const rows = Math.max(3, Math.round(h / 0.13));
  m.lathe([x, y, z], [0, 1, 0], [[0, 0.001], ...Array.from({ length: rows + 1 }, (_, i): [number, number] => [(h * i) / rows, r * (0.74 + 0.26 * (i / rows)) + (i % 2 ? 0.035 : 0)])], 16, (_t, i) => STRAW[i % 3] as Tone, (t, a) => 1 + 0.03 * Math.sin(a * 8 + Math.round(t * rows) * Math.PI));
  m.tube(circle(0, 0, r * 1.02, 16).map(([a, b]): Point => [x + a, y + h, z + b]), 0.06, 5, STRAW[1] as Tone, { closed: true });
  if (handle) m.tube(Array.from({ length: 11 }, (_, i): Point => [x + Math.cos((i / 10) * Math.PI) * r, y + h + Math.sin((i / 10) * Math.PI) * r * 1.05, z]), 0.055, 5, STRAW[0] as Tone);
}

/** A barrel with iron hoops. */
export function barrel(bench: Bench, x: number, y: number, z: number, r: number, h: number): void {
  const rows = 7;
  const belly = (t: number): number => r * (0.86 + 0.14 * Math.sin(t * Math.PI));
  bench('wood').lathe([x, y, z], [0, 1, 0], [[0, 0.001], ...Array.from({ length: rows }, (_, i): [number, number] => [(h * i) / (rows - 1), belly(i / (rows - 1))]), [h, r * 0.76], [h - 0.12, r * 0.74], [h - 0.121, 0.001]], 18, PLANK[0] as Tone, (_t, a) => 1 - 0.02 * Math.abs(Math.sin(a * 9)));
  for (const t of [0.1, 0.32, 0.68, 0.9]) bench('metal').lathe([x, y + h * t - 0.05, z], [0, 1, 0], [[0, belly(t) + 0.01], [0.01, belly(t) + 0.045], [0.13, belly(t) + 0.045], [0.14, belly(t) + 0.01]], 18, DARK);
}

/** A crate, a basket or a barrel with goods in it, for the edges of the way. `kind`: 0 to 7. */
export const HEAPS = 8;
export function heap(assets: Assets, kind: number): string {
  return forge(assets, `market_heap_${kind}`, (bench) => {
    const random = new Random(`heap${kind}`);
    const m = bench('skin');
    const pile = (w_: number, d: number, y: number, r: number, colors: readonly Tone[], what: (x: number, y: number, z: number, r: number, tone: Tone) => void, rows = 2): void => {
      for (let row = 0; row < rows; row++) {
        const nx = Math.max(1, Math.floor((w_ - row * r) / (r * 1.95)));
        const nz = Math.max(1, Math.floor((d - row * r) / (r * 1.95)));
        for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) if (row === 0 || random.next() < 0.75) what(((i + 0.5) / nx - 0.5) * (w_ - row * r) + random.range(-0.04, 0.04), y + row * r * 1.35, ((k + 0.5) / nz - 0.5) * (d - row * r), r * random.range(0.88, 1.08), random.pick(colors));
      }
    };
    switch (kind) {
      case 0:
        crate(bench, 0, 0, 0, 2, 0.9, 1.5, 1);
        pile(1.8, 1.3, 0.55, 0.24, tones('#d8322a', '#e85a34', '#c02a2a'), (x, y, z, r, tone) => apple(m, x, y, z, r, tone));
        break;
      case 1:
        crate(bench, 0, 0, 0, 2.2, 1.1, 1.6, 2);
        for (const [x, z, r, t] of [[-0.55, 0.1, 0.62, 0], [0.55, -0.1, 0.56, 1], [0.05, 0.3, 0.44, 2]] as const) pumpkin(m, x, 0.9 + (t === 2 ? 0.5 : 0), z, r, PUMPKINS[t] as Tone);
        break;
      case 2:
        for (const [x, y, z, r, t] of [[0, 0, 0, 1, 0], [1.35, 0, 0.5, 0.66, 1], [-1.15, 0, 0.6, 0.56, 3], [0.6, 0, 1.15, 0.44, 4]] as const) pumpkin(m, x, y, z, r, PUMPKINS[t] as Tone);
        break;
      case 3:
        basket(bench, 0, 0, 0, 0.86, 0.85, true);
        pile(1.2, 1.2, 0.62, 0.22, tones('#8fb23c', '#b4c84a', '#d8b83c'), (x, y, z, r, tone) => apple(m, x, y, z, r, tone), 2);
        break;
      case 4:
        barrel(bench, 0, 0, 0, 0.9, 1.9);
        pile(1, 1, 1.72, 0.16, tones('#8a9a3c', '#6f8432'), (x, y, z, r, tone) => m.ball(x, y + r, z, [r * 1.5, r, r], tone, 7, 5), 1);
        break;
      case 5:
        crate(bench, 0, 0, 0, 1.9, 1.2, 1.4, 0);
        crate(bench, 0.2, 1.2, -0.05, 1.7, 0.8, 1.2, 3);
        pile(1.5, 1, 1.7, 0.2, tones('#efe8dc', '#e0d4d8', '#c8a0b8'), (x, y, z, r, tone) => m.lathe([x, y, z], [0, 1, 0], [[0, 0.02], [r * 0.3, r], [r * 1.1, r * 0.8], [r * 1.7, r * 0.12], [r * 2.2, 0.02]], 8, tone), 1);
        break;
      case 6:
        // Cabbages.
        crate(bench, 0, 0, 0, 2.2, 0.8, 1.5, 1);
        for (let i = 0; i < 6; i++) {
          const [x, z] = [(i % 3 - 1) * 0.66, i < 3 ? -0.32 : 0.36];
          m.ball(x, 0.86, z, 0.36, GREEN[(i + 1) % 4] as Tone, 9, 7);
          for (let k = 0; k < 6; k++) m.ball(x + Math.cos(k * 1.05) * 0.24, 0.78, z + Math.sin(k * 1.05) * 0.24, [0.24, 0.2, 0.24], GREEN[(i + k) % 4] as Tone, 6, 4);
        }
        break;
      default:
        // Sacks of potatoes and nuts.
        for (const [x, z, k, t] of [[0, 0, 1, 0], [1.2, 0.4, 0.84, 1]] as const) {
          bench('cloth').lathe([x, 0, z], [0, 1, 0], [[0, 0.6 * k], [0.1, 0.76 * k], [0.7 * k, 0.82 * k], [1.3 * k, 0.68 * k], [1.46 * k, 0.76 * k], [1.56 * k, 0.7 * k], [1.4 * k, 0.56 * k]], 14, SACK, (s, a) => 1 + 0.05 * Math.sin(a * 5 + s * 4));
          for (let i = 0; i < 9; i++) m.ball(x + Math.cos(i * 2.4) * 0.4 * k * Math.sqrt(i / 9), 1.36 * k + (i < 3 ? 0.12 : 0), z + Math.sin(i * 2.4) * 0.4 * k * Math.sqrt(i / 9), 0.17 * k, (t ? NUT : POTATO), 7, 5);
        }
    }
  });
}
const SACK = new THREE.Color('#c9ab78');
const NUT = new THREE.Color('#a8662c');
const POTATO = new THREE.Color('#d0a860');

// --------------------------------------------------------------------------------------- stalls

export interface ClothLook {
  /** Half its length along X; its depth from the back edge (at `z`, usually 0) to the front. */
  half: number;
  deep: number;
  z?: number;
  /** Height at the back and at the front. */
  back: number;
  front: number;
  colors: readonly [string, string];
  stripes?: number;
  /** Folds hang so far over the front. */
  fringe?: number;
}

const LUMPS = 4;
/** The striped cloth of an awning, falling from the back to the front, with a scalloped edge. It sags a little between its poles. */
export function awningCloth(m: Mesher, { half, deep, z: start = 0, back, front, colors, stripes = 11, fringe = 0.62 }: ClothLook): void {
  const [a, b] = [new THREE.Color(colors[0]), new THREE.Color(colors[1])];
  const rows = 5;
  const height = (x: number, k: number): number => back + (front - back) * (k / rows) - 0.16 * Math.sin((k / rows) * Math.PI) - 0.05 * Math.sin(((x / half + 1) / 2) * Math.PI * LUMPS) ** 2 * (k / rows);
  const slope = Math.atan2(back - front, deep);
  const [ny, nz] = [Math.cos(slope), Math.sin(slope)];
  for (let i = 0; i < stripes; i++) {
    const [x0, x1] = [-half + (2 * half * i) / stripes, -half + (2 * half * (i + 1)) / stripes];
    const tone = i % 2 ? b : a;
    const line = Array.from({ length: rows + 1 }, (_, k) => {
      const z = start + (deep * k) / rows;
      const light = 1.04 - 0.16 * Math.sin((k / rows) * Math.PI);
      return [m.vertex(x0, height(x0, k), z, 0, ny, nz, x0, z, tone, light), m.vertex(x1, height(x1, k), z, 0, ny, nz, x1, z, tone, light)] as const;
    });
    for (let k = 0; k < rows; k++) {
      const [p, q] = [line[k] as readonly [number, number], line[k + 1] as readonly [number, number]];
      m.triangle(p[0], q[0], q[1]);
      m.triangle(p[0], q[1], p[1]);
    }
    // The edge hangs down in half rounds.
    const y = (x: number): number => height(x, rows);
    const lip = Array.from({ length: 7 }, (_, k) => {
      const t = k / 6;
      const x = x0 + (x1 - x0) * t;
      const low = fringe * (0.55 + 0.45 * Math.sin(t * Math.PI));
      return [m.vertex(x, y(x) + 0.01, start + deep, 0, 0.1, 1, x, 0, tone, 1.02), m.vertex(x, y(x) - low, start + deep + 0.05, 0, 0.1, 1, x, low, tone, 0.86)] as const;
    });
    for (let k = 0; k < 6; k++) {
      const [p, q] = [lip[k] as readonly [number, number], lip[k + 1] as readonly [number, number]];
      m.triangle(p[1], q[1], q[0]);
      m.triangle(p[1], q[0], p[0]);
    }
  }
  // Sides: a narrow strip that hangs down.
  for (const s of [-1, 1]) {
    for (let k = 0; k < rows; k++) {
      const [z0, z1] = [start + (deep * k) / rows, start + (deep * (k + 1)) / rows];
      const [y0, y1] = [height(s * half, k), height(s * half, k + 1)];
      const drop = fringe * 0.62;
      const quad = [[s * half, y0 - drop, z0], [s * half, y1 - drop, z1], [s * half, y1, z1], [s * half, y0, z0]] as [Point, Point, Point, Point];
      m.quad(s > 0 ? [quad[1], quad[0], quad[3], quad[2]] : quad, a, 0.88);
    }
  }
}

/** Goods on a counter from `x0` to `x1`, on the height `y`, in boxes that lean to the front. Kinds: see `STALLS`. */
export function goods(bench: Bench, kind: number, x0: number, x1: number, y: number, z: number, random: Random): void {
  const m = bench('skin');
  const wide = x1 - x0;
  const at = (t: number): number => x0 + wide * t;
  switch (kind % STALLS) {
    case 0: {
      const boxes = Math.max(2, Math.round(wide / 1.5));
      for (let i = 0; i < boxes; i++) {
        const x = at((i + 0.5) / boxes);
        const w1 = wide / boxes - 0.12;
        crate(bench, x, y, z, w1, 0.42, 1.1, i);
        const colors = [tones('#d8322a', '#e85a34'), tones('#8fb23c', '#b4c84a'), tones('#f0a030', '#f7bc48'), tones('#8a3a78', '#6a2c66')][(i + kind) % 4] as Tone[];
        for (let k = 0; k < 12; k++) apple(m, x + ((k % 4) - 1.5) * (w1 / 4.4), y + 0.26 + (k > 7 ? 0.2 : 0) + 0.02 * k, z - 0.32 + (Math.floor(k / 4) % 3) * 0.32, 0.17, random.pick(colors));
      }
      break;
    }
    case 1:
      for (let i = 0; i < Math.round(wide / 0.95); i++) {
        const x = at((i + 0.5) / Math.round(wide / 0.95));
        const r = random.range(0.36, 0.46);
        const tone = random.pick(CHEESES);
        for (let k = 0; k < 1 + (i % 3); k++) cheese(m, x + random.range(-0.05, 0.05), y + k * 0.27, z + random.range(-0.15, 0.2), r, 0.26, k ? random.pick(CHEESES) : tone, 14);
      }
      break;
    case 2:
      for (let i = 0; i < Math.round(wide / 0.8); i++) loaf(m, at((i + 0.5) / Math.round(wide / 0.8)), y + 0.02, z + (i % 2 ? 0.25 : -0.2), random.range(0.75, 1), random.pick(BREADS), random.range(-0.5, 0.5));
      for (let i = 0; i < Math.round(wide / 0.9); i++) pretzel(m, at((i + 0.5) / Math.round(wide / 0.9)), y + 1.05, z - 0.45, 0.3, BREADS[i % 2] as Tone);
      bench('wood').beam([x0, y + 1.36, z - 0.5], [x1, y + 1.36, z - 0.5], 0.08, 0.08, PLANK[1] as Tone, 0.01);
      break;
    case 3:
      for (let i = 0; i < Math.round(wide / 0.85); i++) {
        const x = at((i + 0.5) / Math.round(wide / 0.85));
        bench('metal').lathe([x, y, z + (i % 2 ? 0.2 : -0.2)], [0, 1, 0], [[0, 0.24], [0.5, 0.32], [0.52, 0.34], [0.53, 0.001]], 10, ZINC);
        bunch(bench, x, y + 0.6, z + (i % 2 ? 0.2 : -0.2), 0.44, BLOOMS[(i + kind) % 5] as readonly Tone[], random, 11);
      }
      break;
    case 4:
      for (let i = 0; i < Math.round(wide / 0.6); i++) honey(m, at((i + 0.5) / Math.round(wide / 0.6)), y, z + (i % 2 ? 0.25 : -0.25), random.range(0.2, 0.27), new THREE.Color(random.pick(['#d8434a', '#3f74c8', '#e8a030', '#fbeed6'])));
      break;
    default:
      // Pottery.
      for (let i = 0; i < Math.round(wide / 0.7); i++) {
        const x = at((i + 0.5) / Math.round(wide / 0.7));
        const k = random.range(0.8, 1.15);
        const tone = new THREE.Color(random.pick(['#c8683c', '#4a7ab8', '#e8dcc0', '#7a9a5a']));
        m.lathe([x, y, z + (i % 2 ? 0.2 : -0.2)], [0, 1, 0], [[0, 0.001], [0.001, 0.18 * k], [0.2 * k, 0.31 * k], [0.5 * k, 0.29 * k], [0.66 * k, 0.16 * k], [0.8 * k, 0.2 * k], [0.78 * k, 0.14 * k]], 12, (_t, i_) => (i_ === 3 ? CREAM : tone));
      }
  }
}
export const STALLS = 6;

/** Hangs hearts, garlands or pretzels below the front edge of a stall. */
export function hangers(bench: Bench, kind: number, half: number, y: number, z: number): void {
  const m = bench('skin');
  const count = Math.round(half * 1.7);
  for (let i = 0; i < count; i++) {
    const x = -half + ((i + 0.5) * half * 2) / count;
    bench('cloth').tube([[x, y, z], [x, y - 0.34, z]], 0.018, 3, CREAM);
    if (kind % STALLS === 4) heart(m, x, y - 0.66, z, 0.32, GINGER[i % 3] as Tone, i % 2 ? CREAM : new THREE.Color('#f7a8b8'));
    else if (kind % STALLS === 2) pretzel(m, x, y - 0.6, z, 0.26, BREADS[i % 2] as Tone);
    else if (kind % STALLS === 1) m.tube(Array.from({ length: 6 }, (_, k): Point => [x + 0.05 * Math.sin(k * 2), y - 0.32 - k * 0.12, z]), (t) => 0.09 * (0.6 + 0.4 * Math.sin(t * 15)), 6, new THREE.Color('#9c3a28'));
    else for (let k = 0; k < 4; k++) m.ball(x, y - 0.4 - k * 0.16, z, 0.095, k % 2 ? CREAM : new THREE.Color('#ead8c8'), 6, 5);
  }
}

const STALL_CLOTH = ['red', 'blue', 'amber', 'red', 'blue', 'green'] as const;
/** A whole stall for the edges of the square: 6.4 wide, its counter towards +Z. */
export function marketStall(assets: Assets, kind: number): string {
  return forge(assets, `market_stall_${kind}`, (bench) => {
    const random = new Random(`stall${kind}`);
    const wood = bench('wood');
    for (const x of [-2.9, 2.9]) {
      block(wood, x, 0, -1.7, 0.24, 5.3, 0.24, PLANK[2] as Tone, 0.05);
      block(wood, x, 0, 1.5, 0.22, 4.3, 0.22, PLANK[2] as Tone, 0.05);
    }
    wood.beam([-3.1, 4.2, 1.6], [3.1, 4.2, 1.6], 0.16, 0.16, PLANK[1] as Tone, 0.02);
    counter(bench, 0, 0, 0.8, 2.8, 2.05, 1.5, kind % 2 ? ['#cf3a40', '#fbeed6'] : ['#fbeed6', '#efe0c0']);
    goods(bench, kind, -2.6, 2.6, 2.1, 0.85, random);
    hangers(bench, kind, 2.6, 4.1, 1.62);
    awningCloth(bench('cloth'), { half: 3.3, deep: 4.2, back: 5.35, front: 4.15, z: -1.9, colors: STRIPES[STALL_CLOTH[kind % 6] as string] as readonly [string, string] });
  });
}

/** A table with a cloth that hangs down in folds in front: from -half to half, `tall` high. */
export function counter(bench: Bench, x: number, y: number, z: number, half: number, tall: number, deep: number, colors: readonly [string, string]): void {
  const m = bench('cloth');
  const [a, b] = [new THREE.Color(colors[0]), new THREE.Color(colors[1])];
  block(bench('wood'), x, y + tall - 0.14, z, half * 2 + 0.16, 0.16, deep + 0.1, PLANK[3] as Tone, 0.04);
  const n = Math.round(half * 2 / 0.5);
  const front = z + deep / 2;
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [x - half + (2 * half * i) / n, x - half + (2 * half * (i + 1)) / n];
    const mid = (x0 + x1) / 2;
    const tone = i % 2 ? b : a;
    m.quad([[x0, y + 0.04, front + 0.02], [mid, y + 0.04, front + 0.14], [mid, y + tall - 0.12, front + 0.05], [x0, y + tall - 0.12, front + 0.02]], tone, [0.7, 0.86, 1.05, 0.95]);
    m.quad([[mid, y + 0.04, front + 0.14], [x1, y + 0.04, front + 0.02], [x1, y + tall - 0.12, front + 0.02], [mid, y + tall - 0.12, front + 0.05]], tone, [0.86, 0.7, 0.95, 1.05]);
  }
  for (const s of [-1, 1]) {
    const [z0, z1] = s > 0 ? [front, z - deep / 2] : [z - deep / 2, front];
    m.quad([[x + s * half, y + 0.04, z0], [x + s * half, y + 0.04, z1], [x + s * half, y + tall - 0.12, z1], [x + s * half, y + tall - 0.12, z0]], s > 0 ? b : a, [0.65, 0.65, 0.92, 0.92]);
  }
}

// ------------------------------------------------------------------------------------- hanging

/** Little flags on a cord across a street, `half` to each side; its ends are at y = 0. */
export function bunting(assets: Assets, half: number, kind = 0): string {
  return forge(assets, `market_bunting_${Math.round(half * 2)}_${kind}`, (bench) => {
    const cloth = bench('cloth');
    const count = Math.round(half * 1.15);
    const line = sag([-half, 0, 0], [half, 0, 0], half * 0.13, count * 2);
    cloth.tube(line, 0.035, 4, CREAM);
    const colors = tones('#d8323c', '#fff2dc', '#2f5cb4', '#f4b52c');
    for (let i = 0; i < count; i++) {
      const [p, q] = [line[i * 2] as Point, line[i * 2 + 1] as Point];
      const swing = 0.12 * Math.sin(i * 1.7 + kind);
      plate(cloth, [[p[0] + 0.06, p[1]], [(p[0] + q[0]) / 2 + 0.05, (p[1] + q[1]) / 2 - 1.05], [q[0] + 0.06, q[1]]], swing, 0.03, colors[(i + kind) % 4] as Tone, 1);
    }
  });
}

/** A cord with small round lampions. They shine a little by day already. */
export function lampionCord(assets: Assets, half: number, kind = 0): string {
  return forge(assets, `market_lampions_${Math.round(half * 2)}_${kind}`, (bench) => {
    const count = Math.round(half * 0.7);
    const line = sag([-half, 0, 0], [half, 0, 0], half * 0.14, count * 2);
    bench('cloth').tube(line, 0.04, 4, PLANK[2] as Tone);
    const colors = tones('#ff5a3a', '#ffb02e', '#ffd84a', '#f07aa8', '#5aa8f0', '#6ccf8a');
    for (let i = 0; i < count; i++) {
      const [x, y] = line[i * 2 + 1] as Point;
      lampion(bench, x, y - 0.62, 0, 0.46, colors[(i * 5 + kind) % 6] as Tone);
    }
  });
}

/** A lampion of paper with its middle at a place. */
export function lampion(bench: Bench, x: number, y: number, z: number, r: number, tone: Tone): void {
  bench('cap').lathe([x, y - r, z], [0, 1, 0], Array.from({ length: 9 }, (_, i): [number, number] => {
    const a = 0.22 + (i / 8) * (Math.PI - 0.44);
    return [(1 - Math.cos(a)) * r, Math.sin(a) * r * (i % 2 ? 0.95 : 1.03)];
  }), 12, (t) => mix.copy(tone).multiplyScalar(0.8 + 0.7 * Math.sin(t * Math.PI)));
  for (const s of [-1, 1]) bench('cloth').lathe([x, y + s * r * 0.95, z], [0, s, 0], [[0, r * 0.34], [r * 0.14, r * 0.34], [r * 0.15, 0.001]], 8, GOLD);
}

/** Small spots of light and shade on a colour, for things that are made once. */
export const spotted = (tone: Tone, at: Point, amount = 0.1): Tone => mottled(new THREE.Color(), tone, new THREE.Vector3(...at), amount, 1);
