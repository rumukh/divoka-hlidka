import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Entity, Hole } from '../../game/types';
import type { Assets } from '../assets';
import { wakePart } from '../hoops';
import type { Mesher, Point, Tone } from '../mesher';
import { tones } from '../mesher';
import { gapOfAll, outline, rims } from '../openings';
import { materialName, surface } from '../surface';
import { pileOf, smallShelf, WALNUT } from './books-kit';
import { ALPHABET, chart, enamel, gilding, world } from './books-print';
import { BRASS } from './clock-kit';
import { type Bench, block, build, circle, forge, GOLD, plate } from './town-kit';

/**
 * What stands, swings, flies and falls in the way of this flight. Every model has the size of what hits; the
 * moving parts are kept in `Things`, which gives them life in every picture.
 */

const TAU = Math.PI * 2;
/** Leather of the large volumes. */
const LEATHER = tones('#8c2a36', '#2f5a86', '#3a6a4c', '#a87234', '#5a3a72', '#2a6a70');
const OAK = tones('#b07a44', '#c89256', '#8f6036', '#dcae72');
const PAPER = tones('#e8d5aa', '#c4a878', '#fff2d2');

/** Puts the materials of the game on a model made in code. `skin|gilding` = the copy `gilding` of the skin. */
export function finished(root: THREE.Object3D): THREE.Object3D {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const [name, variant] = materialName(node.material).split('|') as [string, string | undefined];
    node.material = surface(name, variant ?? '');
  });
  return root;
}
const made = (make: (bench: Bench) => void): THREE.Object3D => finished(build(make));

/** A mesh with a geometry of three.js, whose vertices get the plain colour that the shaders expect. */
export function plain(geometry: THREE.BufferGeometry, material: THREE.Material, tone = '#ffffff'): THREE.Mesh {
  const { r, g, b } = new THREE.Color(tone);
  const n = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [r, g, b][i % 3] as number), 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.own = true;
  return mesh;
}

// ------------------------------------------------------------------------------ volumes

/**
 * A large closed book around the origin: its covers look to +Z and -Z, its back to -X. The front cover is gilded.
 */
export function tome(bench: Bench, wide: number, tall: number, thick: number, tone: Tone, bands = 4): void {
  const skin = bench('skin');
  const gold = bench('gold');
  const [w, h, t] = [wide / 2, tall / 2, thick / 2];
  const cover = Math.min(0.34, thick * 0.14);
  const root = -w + thick * 0.3;
  for (const side of [1, -1]) block(skin, (root + w) / 2, -h, side * (t - cover / 2), w - root, tall, cover, tone, 0.08);
  const uv = (m: Mesher, x: number, y: number, z: number, u: number, v: number): number => m.vertex(x, y, z, 0, 0, 1, u, v, tone, 0.94 + 0.12 * v);
  const face = bench(`skin|${gilding()}`);
  const e = 0.12;
  const [a, b, c, d] = [uv(face, root + e, -h + e, t + 0.012, 0, 0), uv(face, w - e, -h + e, t + 0.012, 1, 0), uv(face, w - e, h - e, t + 0.012, 1, 1), uv(face, root + e, h - e, t + 0.012, 0, 1)];
  face.triangle(a, b, c);
  face.triangle(a, c, d);
  // The leaves between the covers.
  block(bench('cloth'), (root + w) / 2 - 0.14, -h + 0.28, 0, w - root - 0.3, tall - 0.56, thick - cover * 2, PAPER[0] as Tone, 0);
  // The rounded back.
  const n = 8;
  const at = (k: number, grow = 0): readonly [number, number, number, number] => {
    const q = (k / n) * Math.PI;
    return [root - Math.sin(q) * (thick * 0.3 + grow), Math.cos(q) * (t + grow), -Math.sin(q), Math.cos(q)];
  };
  for (let k = 0; k < n; k++) {
    const corners = ([[k, h], [k + 1, h], [k + 1, -h], [k, -h]] as const).map(([i, y]) => {
      const [x, z, nx, nz] = at(i);
      return skin.vertex(x, y, z, nx, 0, nz, z, -y, tone, 0.9 + 0.16 * nz);
    }) as [number, number, number, number];
    skin.triangle(corners[0], corners[1], corners[2]);
    skin.triangle(corners[0], corners[2], corners[3]);
  }
  for (let i = 0; i < bands; i++) {
    const y = -h + ((i + 0.7) / (bands + 0.4)) * tall;
    gold.tube(Array.from({ length: n + 1 }, (_, k): Point => { const [x, z] = at(k, 0.04); return [x, y, z]; }), Math.min(0.2, thick * 0.07), 5, GOLD[1] as Tone, { caps: false });
  }
  for (const y of [-h, h]) for (const z of [-t, t]) block(gold, w - 0.42, y > 0 ? h - 0.86 : -h - 0.02, z - 0.02 * Math.sign(z), 0.9, 0.88, 0.44, GOLD[0] as Tone, 0.06);
}

/** So wide is a piece of a volume that is pushed out of the wall. The first one stands so far from the middle of the way. */
const FOLIO = { wide: 3.8, first: 5.9 };

/** A piece of a pushed-out volume: the back (`part` 0), or a third of the cover on its way to the wall. +X is outwards. */
function folio(bench: Bench, r: number, part: number, tone: Tone): void {
  const skin = bench('skin');
  const gold = bench('gold');
  for (let row = -1; row <= 1; row++) {
    const [low, high] = [row * 10.3 - 4.95, row * 10.3 + 4.95];
    const y = (low + high) / 2;
    if (part > 0) {
      const w = FOLIO.wide / 2;
      block(skin, 0, low, 0, w * 2, high - low, r * 2 - 0.2, tone, 0);
      // The gilding goes on from one piece to the next.
      const face = bench(`skin|${gilding()}`);
      const [x0, x1] = [part === 1 ? -w + 0.3 : -w, w];
      const along = (x: number): number => ((part - 1) * w * 2 + x + w - 0.3) / (w * 6 - 0.3);
      const [a, b, c, d] = ([[x0, low + 0.3, 0], [x1, low + 0.3, 0], [x1, high - 0.3, 1], [x0, high - 0.3, 1]] as const).map(([x, v, t]) => face.vertex(x, v, r, 0, 0, 1, along(x), t, tone, 0.8 + 0.3 * t)) as [number, number, number, number];
      face.triangle(a, b, c);
      face.triangle(a, c, d);
      continue;
    }
    // The back is round, with bands of gold; its light comes from the way.
    const n = 9;
    const point = (k: number, grow = 0): readonly [number, number, number, number] => {
      const q = (k / n) * Math.PI;
      return [-r * 0.36 - Math.sin(q) * (r * 0.62 + grow), Math.cos(q) * (r - 0.02 + grow), -Math.sin(q), Math.cos(q)];
    };
    for (let k = 0; k < n; k++) {
      const [a, b, c, d] = ([[k, high], [k + 1, high], [k + 1, low], [k, low]] as const).map(([i, v]) => { const [x, z, nx, nz] = point(i); return skin.vertex(x, v, z, nx, 0, nz, z, -v, tone, 1.02 + 0.14 * nz); }) as [number, number, number, number];
      skin.triangle(a, b, c);
      skin.triangle(a, c, d);
    }
    block(skin, r * 0.32, low, 0, r * 1.38, high - low, r * 2 - 0.04, tone, 0.06);
    plate(gold, [[r * 0.1, low + 0.4], [r * 0.24, low + 0.4], [r * 0.24, high - 0.4], [r * 0.1, high - 0.4]], r + 0.03, 0.05, GOLD[1] as Tone);
    for (const k of [-0.36, -0.12, 0.12, 0.36]) gold.tube(Array.from({ length: n + 1 }, (_, i): Point => { const [x, z] = point(i, 0.03); return [x, y + k * (high - low), z]; }), 0.17, 5, GOLD[1] as Tone, { caps: false });
  }
}

/** One of the volumes that rise from below or come down from above, with its piece of the shelf. */
function snapping(bench: Bench, e: Entity, tone: Tone): void {
  const r = e.radius - 0.06;
  // Those that come from above have a lower end.
  const from = e.low > -50;
  const tall = 11.4;
  const edge = from ? e.low : e.high;
  // Above, the shelf itself comes first; below, the heads of the books.
  const foot = from ? edge + 1.1 : edge - tall;
  const skin = bench('skin');
  const gold = bench('gold');
  const n = 7;
  const arc = (k: number, grow = 0): readonly [number, number, number, number] => {
    const q = (k / n) * Math.PI;
    return [Math.cos(q) * (r + grow), Math.sin(q) * (0.62 + grow) + 1.05, Math.cos(q), Math.sin(q)];
  };
  for (let k = 0; k < n; k++) {
    const [a, b, c, d] = ([[k + 1, foot], [k, foot], [k, foot + tall], [k + 1, foot + tall]] as const).map(([i, y]) => { const [x, z, nx, nz] = arc(i); return skin.vertex(x, y, z, nx, 0, nz, x, -y, tone, 0.86 + 0.26 * nz); }) as [number, number, number, number];
    skin.triangle(a, b, c);
    skin.triangle(a, c, d);
  }
  block(skin, 0, foot, -0.4, r * 2, tall, 2.9, tone, 0.06);
  for (const k of [0.1, 0.3, 0.7, 0.9]) gold.tube(Array.from({ length: n + 1 }, (_, i): Point => { const [x, z] = arc(i, 0.03); return [x, foot + tall * k, z]; }), 0.16, 5, GOLD[1] as Tone, { caps: false });
  plate(gold, circle(0, 0, 0.9, 12).map(([x, y]): [number, number] => [x, y + foot + tall * 0.5]), 1.76, 0.1, GOLD[1] as Tone);
  if (!from) block(bench('cloth'), 0, foot + tall - 0.02, -0.4, r * 1.6, 0.06, 2.4, PAPER[0] as Tone, 0);
  // The shelf goes on from one volume to the next.
  const board = from ? edge : foot - 1.1;
  block(bench('wood'), 0, board, 0, r * 2 + 0.14, 1.1, 4.4, WALNUT[3] as Tone, 0.14);
  gold.tube([[-r - 0.07, board + 0.5, 2.24], [r + 0.07, board + 0.5, 2.24]], 0.15, 5, GOLD[1] as Tone, { caps: false });
  // It hangs on a rod or is pushed by one.
  gold.tube([[0, from ? foot + tall * 0.5 : board, -1.2], [0, from ? 40 : -46, -1.2]], 0.32, 6, BRASS[1] as Tone, { caps: false });
}

// ------------------------------------------------------------------------ wood and brass

function ladder(bench: Bench, r: number, low: number, high: number): void {
  const wood = bench('wood');
  const gold = bench('gold');
  const x = r - 0.36;
  for (const side of [-1, 1]) {
    wood.beam([side * x, low, 0], [side * x, high, 0], 0.72, 0.9, WALNUT[3] as Tone, 0.14);
    for (let y = low + 5; y < high; y += 13) block(gold, side * x, y, 0, 0.92, 0.5, 1.12, BRASS[1] as Tone, 0.06);
    // It hangs in its rail with a hook and rolls on a wheel.
    gold.lathe([side * x, high + 0.7, -0.45], [0, 0, 1], [[0, 0.001], [0.001, 0.86], [0.2, 0.92], [0.45, 0.6], [0.7, 0.92], [0.9, 0.86], [0.901, 0.001]], 14, BRASS[2] as Tone);
    gold.tube([[side * x, high - 0.6, 0.5], [side * x, high + 0.9, 0.7], [side * x, high + 1.9, 0.2], [side * x, high + 1.7, -0.6]], 0.2, 5, BRASS[1] as Tone);
  }
  for (let y = low + 1.6; y < high - 0.8; y += 2.3) wood.tube([[-x, y, 0], [x, y, 0]], 0.27, 6, (WALNUT[1 + (Math.round(y) & 1)] as Tone), { caps: false });
}

/** A long drawer of a card catalogue. +X points into the wall. `front`: the end with the handle. */
function drawer(bench: Bench, r: number, front: boolean, seed: number): void {
  const wood = bench('wood');
  const gold = bench('gold');
  const cards = bench('cloth');
  const h = r - 0.1;
  const [x0, x1] = [front ? -r + 0.7 : -r + 0.3, front ? r : r + 0.4];
  for (const z of [-1, 1]) block(wood, (x0 + x1) / 2, -h, z * (h - 0.2), x1 - x0, h * 1.62, 0.36, OAK[1] as Tone, 0.05, seed);
  block(wood, (x0 + x1) / 2, -h, 0, x1 - x0, 0.36, h * 2 - 0.5, OAK[2] as Tone, 0.04);
  // Hundreds of cards, a few of them pulled up.
  const rng = new Random(seed);
  for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.34) {
    // They stand as high as the front, so that the drawer is full up to where it hits.
    const top = h + (rng.chance(0.2) ? rng.range(0.2, 0.55) : rng.range(-0.06, 0.08));
    const tone = PAPER[rng.int(0, 2)] as Tone;
    cards.quad([[x, -h + 0.4, h - 0.5], [x, -h + 0.4, -h + 0.5], [x, top, -h + 0.5], [x, top, h - 0.5]], tone, [0.4, 0.4, 0.95, 0.95]);
    cards.quad([[x, top, h - 0.5], [x, top, -h + 0.5], [x + 0.24, top, -h + 0.5], [x + 0.24, top, h - 0.5]], tone, 1);
  }
  if (!front) return;
  // The front looks to the way: a raised panel, a label and a ring to pull.
  block(wood, -r + 0.42, -h - 0.1, 0, 0.62, h * 2 + 0.2, h * 2 + 0.2, OAK[3] as Tone, 0.16);
  for (const z of [1, -1]) block(gold, -r + 0.42, -h - 0.16, z * (h + 0.02), 0.72, h * 2 + 0.32, 0.18, BRASS[1] as Tone, 0.05);
  gold.lathe([-r + 0.12, 0, 0], [-1, 0, 0], [[0, 0.62], [0.12, 0.6], [0.2, 0.3], [0.42, 0.34], [0.5, 0.001]], 12, BRASS[1] as Tone);
  gold.tube(Array.from({ length: 14 }, (_, i): Point => [-r - 0.2, -0.78 + Math.cos((i / 14) * TAU) * 0.72, Math.sin((i / 14) * TAU) * 0.72]), 0.15, 5, GOLD[1] as Tone, { closed: true });
  cards.quad([[-r + 0.09, 0.8, -0.95], [-r + 0.09, 0.8, 0.95], [-r + 0.09, 1.5, 0.95], [-r + 0.09, 1.5, -0.95]], PAPER[2] as Tone, 1);
}

/** The foot of a globe: a turned column with three legs, up to `top`. */
function stand(bench: Bench, r: number, top: number, floor: number): void {
  const wood = bench('wood');
  const gold = bench('gold');
  const tall = top - floor;
  wood.lathe([0, floor + 1.4, 0], [0, 1, 0], ([[0, 0.9], [0.04, 1.2], [0.1, 0.7], [0.2, 0.8], [0.5, 1], [0.62, 0.6], [0.72, 0.62], [0.78, 1], [0.84, 0.6], [1, 0.7]] as const).map(([t, w]) => [t * (tall - 1.4), w * r * 1.25] as const), 12, WALNUT[1] as Tone);
  for (const t of [0.05, 0.8]) gold.lathe([0, floor + 1.4 + t * (tall - 1.4), 0], [0, 1, 0], [[-0.2, r * 1.1], [0, r * 1.45], [0.26, r * 1.45], [0.46, r * 1.1]], 12, BRASS[1] as Tone);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    wood.tube([[0, floor + 2.4, 0], [c * 1.4, floor + 2.5, s * 1.4], [c * 2.7, floor + 1, s * 2.7], [c * 3.5, floor + 0.5, s * 3.5]], (t) => 0.55 - 0.18 * t, 6, WALNUT[1] as Tone);
    gold.ball(c * 3.6, floor + 0.55, s * 3.6, 0.55, BRASS[1] as Tone, 8, 6);
  }
}

/** The arms and the planets of an orrery, its sun in the middle. */
function orrery(bench: Bench, e: Entity): void {
  const gold = bench('gold');
  const skin = bench('skin');
  const h = e.radius;
  bench('glow').ball(0, 0, 0, h * 1.25, new THREE.Color('#ffb648'), 16, 11);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    gold.crystal([Math.cos(a) * h * 1.1, Math.sin(a) * h * 1.1, 0], [Math.cos(a), Math.sin(a), 0], h * (i % 2 ? 0.45 : 0.62), h * 0.26, 4, GOLD[0] as Tone, GOLD[1] as Tone, 0, 1.4, 0.8);
  }
  gold.tube(circle(0, 0, h * 1.35, 28, 0.2), h * 0.12, 5, BRASS[1] as Tone, { closed: true });
  const worlds = tones('#d86a4a', '#5fb0a4', '#e0b060', '#a884cc', '#6a90d8');
  for (let i = 0; i < e.arms; i++) {
    const a = (i / e.arms) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (d: number, side = 0, z = 0): Point => [c * d - s * side, s * d + c * side, z];
    const long = e.long;
    gold.beam(at(h), at(long - h * 1.3), h * 0.62, h * 0.7, BRASS[1] as Tone, 0.08);
    for (const side of [-1, 1]) gold.tube(Array.from({ length: 9 }, (_, k): Point => { const t = k / 8; return at(h + t * (long * 0.5), side * h * (0.75 - 0.5 * t) * Math.sin(0.5 + t * 2.4), 0); }), h * 0.13, 5, BRASS[2] as Tone);
    const p = at(long - h * 0.9);
    skin.ball(p[0], p[1], 0, h * 0.98, worlds[(i + e.id) % 5] as Tone, 14, 10);
    gold.tube(Array.from({ length: 20 }, (_, k): Point => { const q = (k / 20) * TAU; return [p[0] + Math.cos(q) * h * 1.3, p[1] + Math.sin(q) * h * 0.4, Math.sin(q) * h * 1.2]; }), h * 0.1, 4, GOLD[1] as Tone, { closed: true });
    const m = at(long * 0.55);
    skin.ball(m[0], m[1], 0, h * 0.72, worlds[(i + e.id + 2) % 5] as Tone, 12, 8);
    gold.lathe(at(long * 0.55, 0, -0.1), [c, s, 0], [[-h * 0.8, h * 0.3], [-h * 0.66, h * 0.44]], 8, BRASS[1] as Tone);
  }
}

/** A book that somebody has left open, 14 wide, in which there is still some ink. It lies on y = 0. */
export const openBook = (assets: Assets): string =>
  forge(assets, 'library_open_book', (bench) => {
    const paper = bench('cloth');
    const ink = bench('skin');
    const rng = new Random('open');
    for (const side of [-1, 1]) {
      const line = Array.from({ length: 8 }, (_, i): readonly [number, number] => { const t = i / 7; return [side * t * 6.8, 0.5 + 1.1 * Math.sin(Math.min(1, t * 1.3) * Math.PI) ** 0.8 * (1 - 0.5 * t)]; });
      block(bench('skin'), side * 3.5, 0, 0, 7.2, 0.4, 10.4, LEATHER[0] as Tone, 0.1);
      line.slice(1).forEach(([x1, y1], i) => {
        const [x0, y0] = line[i] as readonly [number, number];
        const quad = [[x0, y0, 4.9], [x1, y1, 4.9], [x1, y1, -4.9], [x0, y0, -4.9]] as unknown as [Point, Point, Point, Point];
        paper.quad(side > 0 ? quad : [quad[1], quad[0], quad[3], quad[2]], PAPER[2] as Tone, i === 0 ? 0.75 : 1);
        paper.quad([[x0, 0.4, 4.9], [x1, 0.4, 4.9], [x1, y1, 4.9], [x0, y0, 4.9]], PAPER[1] as Tone, 0.9);
        // Lines of text; on the right page they are nearly gone.
        for (let k = 0; k < 9; k++) {
          if (i === 0 || i > 5 || rng.chance(side > 0 ? 0.72 : 0.12)) continue;
          const z = 4 - k * 0.98;
          const word = [[x0, y0 + 0.05, z], [x0 + (x1 - x0) * 0.86, y0 + (y1 - y0) * 0.86 + 0.05, z], [x0 + (x1 - x0) * 0.86, y0 + (y1 - y0) * 0.86 + 0.05, z - 0.36], [x0, y0 + 0.05, z - 0.36]] as unknown as [Point, Point, Point, Point];
          ink.quad(side > 0 ? word : [word[1], word[0], word[3], word[2]], new THREE.Color('#1c1838'), 1);
        }
      });
    }
    // A puddle where they drink.
    ink.lathe([2.6, 1.62, 0.4], [0, 1, 0], [[0, 1.7], [0.08, 1.5], [0.1, 0.001]], 14, new THREE.Color('#141034'), (_t, a) => 1 + 0.18 * Math.sin(a * 3 + 1));
  });

// ------------------------------------------------------------------------------ rings

/** A ring of brass with an engraved band; `beads` stand around it. */
function brassRing(bench: Bench, r: number, thick: number, beads: number): void {
  const gold = bench('gold');
  gold.tube(circle(0, 0, r, 56), thick * 0.72, 9, BRASS[1] as Tone, { closed: true, bump: (_t, a) => 1 + 0.1 * Math.cos(a * 4) });
  for (const [d, z] of [[-0.62, 0.42], [0.62, 0.42]] as const) gold.tube(circle(0, 0, r + d * thick, 56, z * thick), thick * 0.24, 5, GOLD[1] as Tone, { closed: true });
  for (let i = 0; i < beads; i++) {
    const a = (i / beads) * TAU;
    gold.lathe([Math.cos(a) * r, Math.sin(a) * r, thick * 0.6], [0, 0, 1], [[0, thick * 0.3], [thick * 0.16, thick * 0.22], [thick * 0.24, 0.001]], 6, GOLD[1] as Tone);
  }
}

// -------------------------------------------------------------------- walls with openings

const paths = (holes: readonly Hole[], grow = 0): [number, number][][] => holes.map((hole) => outline(hole, grow, 40));

/** A flat front with the openings cut out, its texture in units. It looks to +Z. */
function front(box: readonly [x0: number, x1: number, y0: number, y1: number], holes: readonly Hole[], z: number): THREE.BufferGeometry {
  const [x0, x1, y0, y1] = box;
  const shape = new THREE.Shape([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const line of paths(holes)) shape.holes.push(new THREE.Path(line.map(([x, y]) => new THREE.Vector2(x, y))));
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.translate(0, 0, z);
  return geometry;
}

/** How deep the openings are, and a frame around each of them. */
function framed(bench: Bench, holes: readonly Hole[], z: number, deep: number, wood: string, tone: Tone, trim: Tone): void {
  const m = bench(wood);
  for (const line of paths(holes)) {
    line.forEach(([x, y], i) => {
      const [p, q] = line[(i + 1) % line.length] as [number, number];
      m.quad([[x, y, z - deep], [p, q, z - deep], [p, q, z], [x, y, z]], tone, [0.5, 0.5, 1, 1]);
    });
  }
  for (const line of paths(holes, 0.3)) bench(wood).tube(line.map(([x, y]): Point => [x, y, z + 0.1]), 0.36, 6, tone, { closed: true });
  for (const line of paths(holes, 0.1)) bench('gold').tube(line.map(([x, y]): Point => [x, y, z + 0.34]), 0.13, 5, trim, { closed: true });
}

/** A wall of small drawers. Where some are missing, one can fly through. */
function cabinet(e: Entity, half: number, low: number, high: number): THREE.Object3D {
  const group = new THREE.Group();
  const holes = e.holes.map((hole) => ({ ...hole, x: hole.x, y: hole.y }));
  group.add(plain(front([-half, half, low, high], holes, 0.5), surface('wood'), '#8a5c34'));
  group.add(
    made((bench) => {
      const wood = bench('wood');
      const gold = bench('gold');
      const card = bench('cloth');
      framed(bench, holes, 0.6, 1.6, 'wood', OAK[1] as Tone, GOLD[1] as Tone);
      const [w, h] = [3.1, 2.15];
      const rng = new Random(`cabinet${e.id}`);
      for (let y = low + h / 2; y < high; y += h) {
        for (let x = -half + w / 2; x < half; x += w) {
          const free = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]].every(([a, b]) => gapOfAll(holes, x + (a as number) * w * 0.46, y + (b as number) * h * 0.44) > 0.42);
          if (!free) continue;
          // One or the other has not been closed properly.
          const out = rng.chance(0.12) ? rng.range(0.3, 0.8) : 0;
          block(wood, x, y - h * 0.44, 0.75 + out / 2, w * 0.92, h * 0.88, 0.5 + out, OAK[rng.int(0, 3)] as Tone, 0.1, x + y);
          const z = 1.02 + out;
          card.quad([[x - 0.62, y + 0.22, z], [x + 0.62, y + 0.22, z], [x + 0.62, y + 0.66, z], [x - 0.62, y + 0.66, z]], PAPER[2] as Tone, 1);
          gold.tube([[x - 0.45, y - 0.12, z], [x - 0.3, y - 0.42, z + 0.24], [x + 0.3, y - 0.42, z + 0.24], [x + 0.45, y - 0.12, z]], 0.09, 4, GOLD[1] as Tone);
        }
      }
    }),
  );
  group.add(rims(holes, '#ffd08a', 1.1));
  return group;
}

/** A bookcase that lies across the way. The books have fallen out of some of its compartments. */
function fallenCase(e: Entity, half: number, low: number, high: number): THREE.Object3D {
  const group = new THREE.Group();
  const holes = e.holes;
  group.add(plain(front([-half, half, low, high], holes, -0.7), surface('wood'), '#4a2f24'));
  const rng = new Random(`case${e.id}`);
  const pitch = 5.3;
  for (let y = low; y < high - 2; y += pitch) {
    const row = smallShelf(rng, -half, half, y, pitch - 0.7, (x, u) => gapOfAll(holes, x, u) > 0.45);
    if (row) group.add(row);
  }
  group.add(
    made((bench) => {
      framed(bench, holes, 0.7, 1.5, 'wood', WALNUT[3] as Tone, GOLD[1] as Tone);
      const wood = bench('wood');
      for (let y = low; y < high; y += pitch) {
        // The boards end where an opening begins.
        for (let x = -half; x < half; x += 1.5) if (gapOfAll(holes, x + 0.75, y - 0.3) > 0.7) block(wood, x + 0.75, y - 0.62, 0, 1.52, 0.62, 1.7, WALNUT[2 - (Math.round(y) & 1)] as Tone, 0.05);
      }
      for (let x = -half; x <= half + 0.1; x += half / 2) for (let y = low; y < high; y += 1.5) if (gapOfAll(holes, x, y + 0.75) > 0.8) block(wood, x, y, 0.1, 0.8, 1.52, 1.6, WALNUT[1] as Tone, 0.05);
    }),
  );
  group.add(rims(holes, '#ffcf8a', 0.9));
  return group;
}

/** Half size of the sheet of a map. */
const SHEET = { x: 17.6, low: -10.6, high: 12 };

/** An old map that hangs across the way. Its holes have ragged edges; it stirs in the draught. */
function map(e: Entity): THREE.Object3D {
  const group = new THREE.Group();
  const [nx, ny] = [44, 30];
  const sheet = new THREE.PlaneGeometry(SHEET.x * 2, SHEET.high - SHEET.low, nx, ny);
  sheet.translate(0, (SHEET.high + SHEET.low) / 2, 0);
  const base = surface('cloth', chart(e.id));
  const wide = new THREE.Vector4(0, 0, 0, 0);
  const holes = Array.from({ length: 3 }, (_, i) => { const hole = e.holes[i]; return hole ? new THREE.Vector4(hole.x, hole.y, hole.w, hole.h) : wide.clone(); });
  const material = new THREE.ShaderMaterial({
    name: 'map',
    defines: { ...base.defines },
    // The shared values stay shared, only the openings are its own.
    uniforms: { ...base.uniforms, uTorn: { value: holes } },
    vertexShader: base.vertexShader.replace('vec4 p = vec4(position, 1.0);', 'vec4 p = vec4(position, 1.0);\n  p.z += (sin(p.x * 0.42 + uTime * 1.1) * 0.16 + sin(p.x * 0.9 - uTime * 1.7 + p.y * 0.3) * 0.08) * smoothstep(12.0, 6.0, p.y);'),
    fragmentShader: base.fragmentShader
      .replace('void main() {', 'uniform vec4 uTorn[3];\nvoid main() {')
      .replace(
        '#ifdef INSECT_EYE',
        `float torn = 99.0;
  for (int i = 0; i < 3; i++) if (uTorn[i].z > 0.0) torn = min(torn, (length((vLocal.xy - uTorn[i].xy) / uTorn[i].zw) - 1.0) * min(uTorn[i].z, uTorn[i].w));
  float frayed = texture2D(uNoise, vLocal.xy * 0.09).g * 0.5 + texture2D(uNoise, vLocal.xy * 0.31).r * 0.24;
  if (torn < frayed - 0.36) discard;
  // The torn edge is pale where the fibres show, and brown around it.
  float rim = torn - frayed + 0.36;
  color = mix(vec3(0.95, 0.84, 0.62), color * mix(0.5, 1.0, smoothstep(0.1, 1.3, rim)), smoothstep(0.05, 0.14, rim));
  f.through = 0.5;
  #ifdef INSECT_EYE`,
      ),
    side: THREE.DoubleSide,
  });
  const mesh = plain(sheet, material);
  mesh.userData.alone = true;
  group.add(mesh);
  group.add(
    made((bench) => {
      const wood = bench('wood');
      const gold = bench('gold');
      for (const [y, r] of [[SHEET.high + 0.2, 0.62], [SHEET.low, 0.5]] as const) {
        wood.tube([[-SHEET.x - 1.2, y, 0], [SHEET.x + 1.2, y, 0]], r, 9, WALNUT[1] as Tone);
        for (const side of [-1, 1]) gold.lathe([side * (SHEET.x + 1), y, 0], [side, 0, 0], [[0, r * 1.2], [0.3, r * 1.5], [0.9, r * 1.1], [1.5, r * 1.4], [2, r * 0.4], [2.1, 0.001]], 10, GOLD[1] as Tone);
      }
      for (const side of [-1, 1]) bench('cloth').tube([[side * SHEET.x * 0.8, SHEET.high + 0.6, 0], [side * SHEET.x * 0.5, SHEET.high + 26, 0]], 0.16, 5, new THREE.Color('#c84a48'), { caps: false });
    }),
  );
  group.add(rims(e.holes, '#ffe2a8', 0.3));
  return group;
}

// ------------------------------------------------------------------------ all together

/** What a thing needs to know about the room it stands in. Heights are measured from the way. */
export interface Setting {
  /** The floor below, and how far the walls are away. */
  floor: number;
  half: number;
  /** Half size of the corridor. */
  width: number;
  height: number;
}

type Life = (t: number, e: Entity) => void;

const COATS = ['#a83240', '#2f5f96', '#3f7a52', '#b8803a', '#6a4488', '#2f7a80'] as const;

/** Covers of flying books in several colours. */
export function coat(k: number): string {
  const n = ((k % COATS.length) + COATS.length) % COATS.length;
  const variant = `coat${n}`;
  (surface('skin', variant).uniforms.uTint as THREE.IUniform<THREE.Color>).value.set(COATS[n] as string);
  return variant;
}

export class Things {
  private readonly lives = new Map<number, { e: Entity; live: Life }>();

  constructor(private readonly assets: Assets) {}

  /** Gives the parts of a model the materials of the game; its covers get a colour. */
  model(name: string, covers = ''): THREE.Object3D {
    const object = this.assets.clone(name);
    object.position.set(0, 0, 0);
    object.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const kind = materialName(node.material);
      node.material = surface(kind, kind === 'skin' ? covers : '');
    });
    return object;
  }

  private live(e: Entity, life: Life): void {
    this.lives.set(e.id, { e, live: life });
  }

  /** A model for everything that is a post, a beam or a ball. */
  obstacle(e: Entity, at: Setting): THREE.Object3D | null {
    const holder = new THREE.Group();
    const tone = LEATHER[e.id % LEATHER.length] as Tone;
    const side = Math.sign(e.baseX) || 1;
    switch (e.look) {
      case 'flyer':
        return this.flyer(e);
      case 'spruce': {
        // A slender one: where she flies it must not be much wider than what hits.
        const tree = this.model('spruce_a');
        const tall = 1.6;
        tree.position.y = e.high + 1.5 - new THREE.Box3().setFromObject(tree).max.y * tall;
        tree.scale.set(1.2, tall, 1.2);
        tree.rotation.y = e.id;
        return holder.add(tree);
      }
      case 'gangway':
        return holder.add(made((bench) => gangway(bench, e.radius, at.half - 6)));
      case 'plank':
        return holder.add(made((bench) => plank(bench, e.radius, at.width + 7, e.id)));
      case 'ladder':
        return holder.add(made((bench) => ladder(bench, e.radius, at.floor, 13)));
      case 'pile': {
        const pile = pileOf(e.id, e.radius, at.floor, e.high);
        this.live(e, (t) => {
          pile.rotation.z = Math.sin(t * 1.4 + e.id) * 0.006;
        });
        return holder.add(pile);
      }
      case 'folio': {
        if (e.move?.y) return holder.add(made((bench) => snapping(bench, e, LEATHER[(Math.round(e.baseX / 3.7) + 12) % LEATHER.length] as Tone)));
        const part = Math.round((Math.abs(e.baseX) - FOLIO.first) / FOLIO.wide);
        const piece = made((bench) => folio(bench, e.radius, part, LEATHER[(Math.round(e.s / 44) + (side > 0 ? 1 : 0)) % LEATHER.length] as Tone));
        piece.scale.x = side;
        return holder.add(piece);
      }
      case 'drawer':
      case 'drawer_box': {
        const piece = made((bench) => drawer(bench, e.radius, e.look === 'drawer', e.id));
        piece.scale.x = side;
        return holder.add(piece);
      }
      case 'globe':
        return this.globe(e);
      case 'stand':
        return holder.add(made((bench) => stand(bench, e.radius, e.high, at.floor)));
      case 'chandelier': {
        const lustre = this.model('lustre');
        lustre.scale.setScalar(e.radius);
        const chain = made((bench) => bench('gold').tube([[0, e.radius * 1.1, 0], [0, e.radius * (14 / 1.6), 0]], 0.13, 5, BRASS[1] as Tone, { caps: false }));
        return holder.add(lustre, chain);
      }
      case 'pendulum':
        return holder.add(made((bench) => hangingLamp(bench, e.low, e.radius)));
      case 'tome': {
        const book = made((bench) => tome(bench, e.radius * 2.05, e.high - at.floor, e.radius * 2, tone, 5));
        book.rotation.y = Math.PI / 2;
        book.position.y = (e.high + at.floor) / 2;
        return holder.add(book);
      }
      case 'tumbler': {
        const book = made((bench) => tome(bench, e.radius * 1.55, e.radius * 1.85, e.radius * 1.05, tone, 3));
        holder.userData.gait = 'tumble';
        return holder.add(book);
      }
      case 'planet':
        return this.planet(e);
      default:
        return null;
    }
  }

  /** Rings, arms and walls. */
  hazard(e: Entity, at: Setting): THREE.Object3D | null {
    const holder = new THREE.Group();
    switch (e.look) {
      case 'cabinet':
        return cabinet(e, at.width + 9.4, at.floor, at.height + 12);
      case 'case':
        return fallenCase(e, at.width + 7, at.floor, at.height + 7);
      case 'map':
        return map(e);
      case 'orrery': {
        const wake = wakePart(e);
        const mesh = new THREE.Mesh(wake.geometry, wake.material);
        mesh.userData.own = true;
        if (wake.order !== undefined) mesh.renderOrder = wake.order;
        return holder.add(made((bench) => orrery(bench, e)), mesh);
      }
      case 'lens':
      case 'armilla': {
        holder.add(made((bench) => brassRing(bench, e.long, e.radius, e.look === 'lens' ? 24 : 12)));
        if (e.look === 'armilla') {
          // Two thin rings turn around the large one.
          const turning = [0, 1].map((k) => {
            const ring = made((bench) => bench('gold').tube(circle(0, 0, e.long + e.radius * (0.5 + k * 0.45), 44), 0.1, 5, GOLD[1] as Tone, { closed: true }));
            holder.add(ring);
            return ring;
          });
          this.live(e, (t) => turning.forEach((ring, k) => ring.rotation.set(Math.sin(t * 0.8 + k * 2) * 0.26, Math.cos(t * 0.7 + k) * 0.26, 0)));
        }
        return this.lit(holder, e, e.look === 'lens' ? '#a8d8ff' : '#ffd98a');
      }
      case 'glasses': {
        const upright = new THREE.Group();
        upright.add(made((bench) => spectacle(bench, e.long, e.radius, -Math.sign(e.baseX || 1))));
        holder.add(upright);
        // Rings turn slowly by themselves; a pair of glasses would look drunk.
        this.live(e, () => {
          upright.rotation.z = -(holder.parent?.rotation.z ?? 0);
        });
        return this.lit(holder, e, '#a8d8ff');
      }
      default:
        return null;
    }
  }

  private lit(holder: THREE.Group, e: Entity, color: string): THREE.Group {
    const light = rims([{ x: 0, y: 0, w: e.long - e.radius, h: e.long - e.radius, round: true }], color, e.radius * 0.7);
    light.userData.own = true;
    return holder.add(light);
  }

  private flyer(e: Entity): THREE.Object3D {
    const holder = new THREE.Group();
    const bird = this.model('flyer', coat(e.id));
    bird.scale.setScalar(e.radius * 1.12);
    holder.add(bird);
    const [left, right] = [bird.getObjectByName('flyer_left'), bird.getObjectByName('flyer_right')];
    // Far away it glides on raised wings.
    if (left) left.rotation.z = -0.6;
    if (right) right.rotation.z = 0.6;
    const seed = e.id * 1.7;
    const beat = e.rush > 0 ? 11 : 8;
    this.live(e, (t, now) => {
      const a = Math.sin(t * beat + seed);
      const wing = 0.24 + a * 0.62;
      if (left) left.rotation.z = -wing;
      if (right) right.rotation.z = wing;
      bird.position.y = -a * 0.24;
      // It looks where it flies, and at the hero while it waits.
      const across = now.cross ? Math.sign(now.cross.x - now.baseX) : 0;
      const turn = now.cross ? (now.began >= 0 ? across * 1.25 : across * 0.7) : Math.sin(t * 0.8 + seed) * 0.35;
      bird.rotation.y += (turn - bird.rotation.y) * 0.12;
      bird.rotation.x = 0.16 + Math.sin(t * 1.3 + seed) * 0.08;
      bird.rotation.z = now.cross && now.began >= 0 ? -across * 0.22 : Math.sin(t * 1.1 + seed) * 0.12;
    });
    return holder;
  }

  private globe(e: Entity): THREE.Object3D {
    const holder = new THREE.Group();
    const r = e.radius;
    const ball = plain(new THREE.SphereGeometry(r * 0.94, 30, 20), surface('skin', world(e.id)));
    const axis = new THREE.Group();
    axis.add(ball);
    holder.add(axis);
    const rolling = e.cross !== null;
    if (rolling) {
      axis.add(made((bench) => { for (const k of [0, 1]) bench('gold').tube(circle(0, 0, r * 0.97, 36).map(([x, y]): Point => (k ? [x, y, 0] : [x, 0, y])), r * 0.045, 6, BRASS[1] as Tone, { closed: true }); }));
      this.live(e, (_t, now) => {
        axis.rotation.z = -(now.x - now.baseX) / r;
      });
      return holder;
    }
    axis.rotation.z = -0.38;
    holder.add(
      made((bench) => {
        const gold = bench('gold');
        // The meridian ring that holds it, and its two pins.
        gold.tube(Array.from({ length: 27 }, (_, i): Point => { const a = -2.0 + (i / 26) * 4.6 - 0.38; return [Math.sin(a) * r * 1.02, Math.cos(a) * r * 1.02, 0]; }), r * 0.055, 6, BRASS[1] as Tone);
        for (const s of [1, -1]) gold.lathe([Math.sin(0.38) * r * 0.9 * s, Math.cos(0.38) * r * 0.9 * s, 0], [Math.sin(0.38) * s, Math.cos(0.38) * s, 0], [[0, 0.16], [r * 0.12, 0.3], [r * 0.2, 0.18], [r * 0.26, 0.001]], 8, GOLD[1] as Tone);
      }),
    );
    ball.rotation.y = e.id;
    return holder;
  }

  private planet(e: Entity): THREE.Object3D {
    const holder = new THREE.Group();
    const r = e.radius;
    const k = e.id % 3;
    const ball = plain(new THREE.SphereGeometry(r * (k === 1 ? 0.8 : 0.96), 26, 18), surface('skin', world(k)));
    const tilt = new THREE.Group();
    tilt.rotation.set(0.3, 0, 0.35 - k * 0.3);
    tilt.add(ball);
    tilt.add(
      made((bench) => {
        const gold = bench('gold');
        if (k === 1) for (const [q, w] of [[1.02, 0.09], [1.2, 0.06]] as const) gold.tube(circle(0, 0, r * q, 40).map(([x, y]): Point => [x, 0, y]), r * w, 5, GOLD[1] as Tone, { closed: true });
        else gold.tube(circle(0, 0, r * 0.99, 36).map(([x, y]): Point => [x, 0, y]), r * 0.05, 5, BRASS[1] as Tone, { closed: true });
      }),
    );
    // It hangs on a rod from the dome.
    holder.add(tilt, made((bench) => bench('gold').tube([[0, r * 0.9, 0], [0, 40, 0]], 0.12, 4, BRASS[1] as Tone, { caps: false })));
    ball.rotation.y = e.id;
    return holder;
  }

  /** `now`: the moving parts of what is near. What has been passed is forgotten. */
  update(s: number, t: number): void {
    for (const [id, { e, live }] of this.lives) {
      if (e.s < s - 40) this.lives.delete(id);
      else if (e.s < s + 260) live(t, e);
    }
  }
}

// ------------------------------------------------------------------ the rest of the joiners

/** A little bridge of planks from one gallery to the other. */
function gangway(bench: Bench, r: number, half: number): void {
  const wood = bench('wood');
  const gold = bench('gold');
  const h = r - 0.08;
  for (const z of [-1, 1]) wood.beam([-half, 0, z * (r - 0.3)], [half, 0, z * (r - 0.3)], h * 1.7, 0.55, WALNUT[1] as Tone, 0.12);
  const n = Math.round(half / 1.1);
  for (let i = 0; i < n; i++) block(wood, -half + (i + 0.5) * ((half * 2) / n), h * 0.72, 0, (half * 2) / n - 0.12, 0.42, r * 2, WALNUT[(i * 5) % 3 === 0 ? 3 : 1] as Tone, 0.06, i);
  block(wood, 0, -h, 0, half * 2, 0.34, r * 1.7, WALNUT[2] as Tone, 0.05);
  for (const y of [-h * 0.62, h * 0.5]) gold.tube([[-half, y, r + 0.02], [half, y, r + 0.02]], 0.1, 4, GOLD[1] as Tone, { caps: false });
  for (let x = -half + 2; x < half; x += 3.4) gold.lathe([x, -0.05, r - 0.05], [0, 0, 1], [[0, 0.5], [0.1, 0.46], [0.16, 0.2], [0.24, 0.001]], 8, BRASS[1] as Tone);
}

/** A shelf that has come down and got stuck across the way. */
function plank(bench: Bench, r: number, half: number, seed: number): void {
  const wood = bench('wood');
  const h = r - 0.06;
  block(wood, 0, -h, 0, half * 2, h * 2, r * 1.8, WALNUT[seed % 2 ? 1 : 0] as Tone, 0.2, seed);
  wood.tube([[-half, h * 0.2, r * 0.9], [half, h * 0.2, r * 0.9]], h * 0.62, 7, WALNUT[3] as Tone, { caps: false });
  bench('gold').tube([[-half, -h * 0.66, r * 0.94], [half, -h * 0.66, r * 0.94]], 0.13, 4, GOLD[1] as Tone, { caps: false });
  const rng = new Random(seed);
  for (let i = 0; i < 5; i++) block(bench('gold'), rng.range(-half * 0.8, half * 0.8), -h * 0.2, r * 0.98, 2.4, 0.7, 0.2, BRASS[1] as Tone, 0.05);
}

/** A lamp with a green shade on a long rod; its lowest point is at `low`, it hangs from 14 above the way. */
function hangingLamp(bench: Bench, low: number, r: number): void {
  const gold = bench('gold');
  gold.tube([[0, low + 3, 0], [0, 15.5, 0]], 0.28, 7, BRASS[1] as Tone, { caps: false });
  for (let y = low + 5; y < 14; y += 3.2) gold.ball(0, y, 0, 0.52, BRASS[2] as Tone, 8, 6);
  const shade = ([[0.35, 0.72], [0.62, 0.98], [1.3, 1], [2.1, 0.8], [2.7, 0.46], [3, 0.18]] as const).map(([y, w]) => [y, w * r] as const);
  bench('glass').lathe([0, low, 0], [0, 1, 0], shade, 20, (t) => new THREE.Color('#1c8a58').lerp(new THREE.Color('#5fe0a0'), t * 0.6));
  gold.tube(circle(0, 0, r * 0.98, 26).map(([x, z]): Point => [x, low + 0.62, z]), 0.16, 5, GOLD[1] as Tone, { closed: true });
  bench('glow').ball(0, low + 0.86, 0, [r * 0.56, r * 0.48, r * 0.56], new THREE.Color('#ffce7a'), 14, 9);
  gold.ball(0, low + 0.06, 0, 0.26, GOLD[1] as Tone, 8, 6);
}

/** An enamel sign with letter `n` of the alphabet on an arm of brass, which starts at the origin and points towards the way. */
export function letterSign(n: number, side: number): THREE.Object3D {
  const [i, half, x] = [n % ALPHABET.length, 2.3, -side * 3.1];
  return made((bench) => {
    const gold = bench('gold');
    gold.tube([[side * 0.4, 2.2, 0], [-side * 5.8, 2.2, 0]], 0.17, 6, BRASS[1] as Tone);
    gold.ball(-side * 5.9, 2.2, 0, 0.42, GOLD[1] as Tone, 8, 6);
    gold.tube(Array.from({ length: 9 }, (_, k): Point => { const a = (k / 8) * (Math.PI / 2); return [-side * 2.6 * Math.sin(a), 2.2 - 2.4 * Math.cos(a), 0]; }), 0.13, 5, BRASS[0] as Tone);
    for (const dx of [-1.5, 1.5]) gold.tube([[x + dx, 2.2, 0], [x + dx, half - 0.5, 0]], 0.07, 4, BRASS[0] as Tone, { caps: false });
    const y = -0.8;
    for (const z of [0.14, -0.14]) {
      const face = bench(`skin|${enamel()}`);
      const white = new THREE.Color('#ffffff');
      const [u0, v1] = [(i % 7) / 7, 1 - Math.floor(i / 7) / 6];
      const at = (a: number, b: number, u: number, v: number): number => face.vertex(x + a * half * Math.sign(z), y + b * half, z, 0, 0, Math.sign(z), u0 + u / 7, v1 - (1 - v) / 6, white, 0.92 + 0.12 * b);
      const ids = [at(-1, -1, 0, 0), at(1, -1, 1, 0), at(1, 1, 1, 1), at(-1, 1, 0, 1)] as const;
      face.triangle(ids[0], ids[1], ids[2]);
      face.triangle(ids[0], ids[2], ids[3]);
    }
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]): Point => [x + (a as number) * half, y + (b as number) * half, 0]);
    gold.tube(corners, 0.2, 5, BRASS[1] as Tone, { closed: true });
  });
}

/** One glass of a pair of spectacles, with half of the bridge. `inwards`: on which side the other glass is. */
function spectacle(bench: Bench, r: number, thick: number, inwards: number): void {
  const gold = bench('gold');
  gold.tube(circle(0, 0, r, 48), thick * 0.86, 9, BRASS[1] as Tone, { closed: true });
  gold.tube(circle(0, 0, r - thick * 0.62, 48, thick * 0.5), thick * 0.2, 5, GOLD[1] as Tone, { closed: true });
  const x = inwards * r;
  gold.tube([[x * 0.93, 1.3, 0], [x + inwards * 0.35, 2.2, 0.1], [x + inwards * 0.82, 2.5, 0.1]], thick * 0.62, 7, BRASS[1] as Tone, { caps: false });
  gold.lathe([-x - inwards * -0.1, 0.8, -0.3], [-inwards, 0, 0], [[0, thick * 0.7], [0.5, thick * 0.9], [0.9, thick * 0.5]], 8, GOLD[1] as Tone);
  gold.tube([[-x - inwards * 0.7, 0.8, -0.4], [-x - inwards * 1.3, 0.9, -2.4], [-x - inwards * 2.4, 0.8, -4.6]], thick * 0.5, 6, BRASS[1] as Tone);
}
