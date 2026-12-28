import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Entity } from '../../game/types';
import type { Assets } from '../assets';
import type { Point } from '../mesher';
import { type Cutter, type Kind, paper, piece, type Sheet } from './paper-kit';
import type { Print } from './paper-print';
import { bloom, owl, wayTree } from './paper-props';
import { both, circle, cloud, cut, DRAGON, DRESS, HORSE, leaf, type Line, moved, PEG, puff, RABBIT, scarecrow, SHIRT, SOCK, SOLDIER, spruce, star, stork, topiary, TROUSERS, trunk, turned, WOLF, WOLF_JAW } from './paper-shapes';
import type { World } from './paper-worlds';

/**
 * Everything of paper that is in the way. What hits is as large as the flight says; whatever is wider is out of
 * reach. Models that stand on the page have their foot at y = 0 and the way `DEEP` above it, all others have
 * their middle at the origin.
 */

/** The page lies so far below the way. */
export const DEEP = 17;
const TAU = Math.PI * 2;
const pick = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length] as T;

/** Black card with a rim that shines, so that nobody flies into the dark. */
export const NIGHT_CARD = { tone: '#0b0e1a', edge: '#cfe4ff', margin: 0.3, glow: 0.8 } as const satisfies Partial<Sheet>;
const EMBER = { tone: '#ffcf5a', glow: 1.7, own: true } as const satisfies Partial<Sheet>;

interface Recipe {
  kind: Kind;
  /** It stands on the page (or hangs from the sky) instead of floating around its middle. */
  foot?: boolean;
  /** Throws a shadow on the page. */
  shade?: boolean;
  make(c: Cutter, e: Entity, k: number, world: World): void;
}

// ------------------------------------------------------------------------------ the meadow

/** A little sheep that stands at a place. */
function sheep(c: Cutter, x: number, y: number, z: number, s: number, side: 1 | -1, rng: Random): void {
  for (const dx of [-0.62, 0.52]) c.cut(moved([[-0.13, 0], [0.13, 0], [0.13, 0.9], [-0.13, 0.9]], dx, 0, s), { tone: '#4a3a58', at: [x, y, z] });
  c.cut(moved(puff(2.5, 1.65, 8, rng, 1.45), 0, 0, s), { tone: '#fbf4e4', at: [x, y, z + 0.18], margin: 0.08, thick: 0.16 });
  c.cut(moved(cut([[0.75, 1.2], [1.25, 0.95], [1.75, 1.2], [1.8, 1.75], [1.3, 2.05], [0.85, 1.8]]), 0, 0, side * s, s), { tone: '#4a3a58', at: [x, y, z + 0.4], thick: 0.14 });
  c.cut(moved(circle(1.42, 1.6, 0.1, 7), 0, 0, side * s, s), { tone: '#fff6d8', at: [x, y, z + 0.5], thick: 0.04 });
}

/** A hill of three layers that jumps up; one flies over it. `top`: its height above the page. */
function mound(c: Cutter, k: number, top: number, world: World): void {
  const rng = new Random(`mound ${k}`);
  const dome = cut(both([[5, 0, 1], [4.95, top * 0.44], [4.55, top * 0.74], [3.6, top * 0.92], [2, top], [0, top + 0.1]]), 4);
  const prints: readonly Print[] = ['dots', 'folk', 'stripes', 'scales', 'squares', 'slant'];
  c.cut(dome, { tone: pick(world.hills, k + 1), print: pick(prints, k), ink: 0.42, margin: 0.28 });
  c.cut(moved(dome, -0.9, 0, 0.86, 0.78), { tone: pick(world.hills, k + 3), print: pick(prints, k + 2), ink: 0.42, at: [0, 0, 0.8], margin: 0.26, late: 0.35 });
  c.cut(moved(dome, 1, 0, 0.8, 0.56), { tone: pick(world.hills, k), print: pick(prints, k + 4), ink: 0.42, at: [0, 0, 1.6], margin: 0.26, late: 0.7 });
  sheep(c, 1.2, top * 0.56 - 0.1, 1.7, 1.15, k % 2 ? 1 : -1, rng);
  if (k % 3 === 0) sheep(c, -2.4, top * 0.74, 0.9, 0.85, 1, rng);
  c.tab(0, 7, undefined, 2.6);
}

/** A cloud that comes down on its threads, fast asleep. One flies under it. `low`: its flat foot. */
function cloudlet(c: Cutter, k: number, low: number): void {
  const rng = new Random(`cloudlet ${k}`);
  c.cut(moved(cloud(8.2, 6.8, 6, rng), 0, low + 1.4), { tone: '#a9d9d8', print: 'waves', ink: 0.35, at: [0, 0, -0.6], margin: 0.26, thin: 0.4 });
  c.cut(moved(cloud(7.9, 5, 6, rng), 0, low + 0.05), { tone: '#f4f6ee', at: [0, 0, 0.3], margin: 0.28, thin: 0.35 });
  const ink = { tone: '#3a5478', at: [0, 0, 0.5] as Point, thick: 0.06, own: true };
  for (const side of [-1, 1]) {
    c.cut(cut([[side * 1.3 - 0.6, low + 2.35], [side * 1.3, low + 1.95], [side * 1.3 + 0.6, low + 2.35], [side * 1.3 + 0.5, low + 2.42], [side * 1.3, low + 2.12], [side * 1.3 - 0.5, low + 2.42]]), ink);
    c.cut(circle(side * 2.4, low + 1.6, 0.42, 9), { ...ink, tone: '#f4a0a8' });
  }
  c.cut(cut([[-0.35, low + 1.5], [0, low + 1.24], [0.35, low + 1.5], [0, low + 1.36]]), ink);
  for (const x of [-2.9, 2.7]) c.thread([x, low + 4, 0], [x, 64, 0], 0.05);
}

// ------------------------------------------------------------------------------- the woods

/** A branch across the way with a small owl on it. `y`: its height above the page. */
function bough(c: Cutter, k: number, y: number, r: number, world: World): void {
  const rng = new Random(`bough ${k}`);
  const side = k % 2 ? 1 : -1;
  const look = pick(world.trees, k + 2);
  const wave = (x: number): number => y + 0.22 * Math.sin(x * 0.42 + k);
  const thick = (x: number): number => (r - 0.05) * (1 + 0.08 * Math.sin(x * 1.3)) * Math.min(1, (x * -side + 14) / 26 + 0.45, (13.4 + x * side) / 3);
  const xs = Array.from({ length: 25 }, (_, i) => side * (15.8 - i * 1.2));
  const wood = { tone: look.bark, print: 'grain', ink: 0.7, knee: 0 } as const;
  c.cut([...xs.map((x) => [x, wave(x) - thick(x)] as const), ...[...xs].reverse().map((x) => [x, wave(x) + thick(x)] as const)], { ...wood, margin: 0.18, late: 0.5, thick: 0.5 });
  const tall = y + 11;
  for (const [i, a] of [0, TAU / 4].entries()) c.cut(moved(trunk(1.7, tall - 4, rng), side * 16.8, 0), { ...wood, margin: i ? 0 : 0.2, ...(i ? { at: [0, 0, 0.2] as Point } : {}), late: a ? 0.2 : 0 });
  for (const [i, [x, dy, s]] of ([[23.6, 0, 1], [28, -2.4, 0.7], [19.8, -1.4, 0.56]] as const).entries()) c.cut(puff(17 * s, 13 * s, 9, rng, tall - 1 + dy), { tone: i ? look.crown : look.inner, print: 'veins', ink: 0.5, at: [side * x, 0, 0.6 + i * 0.6], margin: 0.28, late: 0.4 + i * 0.2 });
  // Twigs with leaves, not farther from the wood than one can see through.
  for (let i = 0; i < 8; i++) {
    const x = side * (10.6 - i * 3);
    const up = i % 2 ? 1 : -1;
    for (const a of [-0.7, 0.05, 0.75]) c.cut(turned(leaf(1.75, 0.85), a + (up > 0 ? 0 : Math.PI)), { tone: a === 0.05 ? look.inner : look.crown, print: 'veins', ink: 0.5, at: [x, wave(x) + up * thick(x) * 0.72, 0.4], margin: 0.07, thick: 0.12, thin: 0.4, late: 0.8 });
  }
  owl(c, -side * 2.6, wave(-side * 2.6) + r * 0.86, 0.45, 0.6);
  c.tab(side * 16.8, 5);
}

// ------------------------------------------------------------------------------ the cutting

/** Paper dolls that hold hands: the soldiers of the captain. `y` above the page. */
function garland(c: Cutter, k: number, y: number): void {
  for (let i = -4; i <= 4; i++) {
    const [x, h] = [i * 3.16, y - 0.62 + 0.18 * Math.cos(i * 0.8)];
    c.cut(moved(SOLDIER, x, h), { tone: (i + k) % 2 ? '#d8424c' : '#3f63b4', at: [0, 0, 0.12 * (i % 2)], margin: 0.13, thick: 0.18, late: Math.abs(i) * 0.12 });
    // Sashes and round eyes.
    for (const side of [-1, 1]) {
      c.cut(moved([[-0.42, -0.5], [-0.28, -0.5], [0.34, 0.42], [0.2, 0.42]], x, h, side, 1), { tone: '#f6ecd0', at: [0, 0, 0.24], thick: 0.05, late: Math.abs(i) * 0.12 });
      c.cut(circle(x + side * 0.22, h + 1.52, 0.17, 8), { tone: '#fff6d8', at: [0, 0, 0.26], thick: 0.05, late: Math.abs(i) * 0.12 });
      c.cut(circle(x + side * 0.19, h + 1.5, 0.08, 6), { tone: '#241a30', at: [0, 0, 0.32], thick: 0.03, late: Math.abs(i) * 0.12 });
    }
  }
  for (const side of [-1, 1]) {
    // Pencils hold the chain.
    c.cut([[side * 14.9 - 0.8, 0], [side * 14.9 + 0.8, 0], [side * 14.9 + 0.8, y + 2], [side * 14.9 + 0.22, y + 4], [side * 14.9 - 0.22, y + 4], [side * 14.9 - 0.8, y + 2]], { tone: '#e8a83c', print: 'grain', ink: 0.3, margin: 0.2, thick: 0.9, late: 0.1 });
    c.cut([[side * 14.9 - 0.3, y + 3.7], [side * 14.9 + 0.3, y + 3.7], [side * 14.9, y + 4.8]], { tone: '#2a2438', thick: 0.5, late: 0.1 });
    c.thread([side * 14.6, y - 0.4, 0], [side * 12.7, y - 0.5, 0], 0.09, '#f4ecd8');
  }
}

// ------------------------------------------------------------------------------- the garden

/** Washing on a line: whoever lives here is about as large as a bat. `y` above the page. */
function washing(c: Cutter, k: number, y: number): void {
  const line = (x: number): number => y + 1.42 - 0.0016 * (196 - x * x);
  const shapes: readonly (readonly [Line, string, Print])[] = [[SHIRT, '#f6f0e0', 'stripes'], [SOCK, '#e8604c', 'slant'], [TROUSERS, '#5a8ad8', 'plain'], [DRESS, '#ffc04c', 'dots'], [SOCK, '#58b88c', 'stripes'], [SHIRT, '#f08ab0', 'checks'], [TROUSERS, '#8a6ad0', 'dots']];
  for (let i = 0; i < 7; i++) {
    const x = -10.4 + i * 3.45;
    const [shape, tone, print] = pick(shapes, i + k * 2);
    c.cut(shape, { tone, print, ink: 0.7, size: 0.5, at: [x, line(x) - 0.05, 0.1 * (i % 2)], margin: 0.1, thick: 0.12, thin: 0.5, late: 0.2 + i * 0.1, shade: [0.8, 1.08] });
    for (const dx of [-0.6, 0.6]) c.cut(PEG, { tone: '#d89a54', at: [x + dx, line(x) + 0.12, 0.3], thick: 0.16, late: 0.2 + i * 0.1 });
  }
  for (let i = 0; i < 8; i++) {
    const [a, b] = [-14 + i * 3.5, -10.5 + i * 3.5];
    c.thread([a, line(a), 0], [b, line(b), 0], 0.07, '#fff4dc');
  }
  for (const side of [-1, 1]) {
    c.cut([[side * 14.2 - 0.4, 0], [side * 14.2 + 0.4, 0], [side * 14.2 + 0.34, y + 1.4], [side * 14.2 + 0.7, y + 2.6], [side * 14.2 + 0.3, y + 2.6], [side * 14.2, y + 1.7], [side * 14.2 - 0.3, y + 2.6], [side * 14.2 - 0.7, y + 2.6], [side * 14.2 - 0.34, y + 1.4]], { tone: '#a87850', print: 'grain', ink: 0.7, margin: 0.12, thick: 0.6 });
    c.tab(side * 14.2, 3);
  }
}

/** A scarecrow on its pole; `tall` above the page. */
function guard(c: Cutter, tall: number): void {
  const b = tall - 7;
  c.cut(moved(scarecrow(tall), 0, 0, 0.84, 1), { tone: '#e88a4c', print: 'checks', ink: 0.7, size: 0.5, margin: 0.16 });
  c.cut([[-0.34, 0], [0.34, 0], [0.3, b + 0.4], [-0.3, b + 0.4]], { tone: '#a87850', print: 'grain', ink: 0.7, at: [0, 0, 0.3], thick: 0.5 });
  c.cut(circle(0, b + 4.5, 0.98, 12), { tone: '#f6e2b4', at: [0, 0, 0.36], margin: 0.08, late: 0.3 });
  c.cut(cut(both([[1.75, b + 5.2, 1], [1.75, b + 5.55, 1], [0.92, b + 5.6, 1], [0.7, b + 6.9], [0, b + 6.75]])), { tone: '#6a4a86', print: 'dots', ink: 0.7, size: 0.3, at: [0, 0, 0.5], margin: 0.08, late: 0.4 });
  for (const side of [-1, 1]) {
    c.cut(circle(side * 0.36, b + 4.72, 0.13, 7), { tone: '#2c2038', at: [0, 0, 0.5], thick: 0.06, late: 0.3 });
    for (const a of [-0.35, 0, 0.35]) c.cut(moved(turned([[0, -0.07], [0.7, -0.02], [0.7, 0.04], [0, 0.07]], a), side * 2.75, b + 2.9, side, 1), { tone: '#ffd768', at: [0, 0, 0.3], thick: 0.06, late: 0.5 });
  }
  c.cut(cut([[-0.5, b + 4.3], [0, b + 3.96], [0.5, b + 4.3], [0, b + 4.1]]), { tone: '#c8404c', at: [0, 0, 0.5], thick: 0.06, late: 0.3 });
  c.tab(0, 2.4);
}

/** A stork; `tall` above the page. */
function wader(c: Cutter, tall: number): void {
  const b = tall - 5.2;
  const [k, off] = [0.64, -0.42];
  const body = moved(stork(tall), off, 0, k, 1);
  c.cut(body, { tone: '#f8f2e4', margin: 0.1 });
  c.cut(moved(cut([[-4.4, b + 0.7, 1], [-2.6, b + 0.45], [-0.6, b + 0.7], [0.4, b + 1.5], [-0.6, b + 1.9], [-3.2, b + 1.5]]), off, 0, k, 1), { tone: '#2c2a44', print: 'hatch', ink: 0.4, at: [0, 0, 0.3], margin: 0.08, late: 0.3 });
  c.cut(moved([[2.35, b + 4.12], [5.45, b + 3.46], [2.55, b + 4.72]], off, 0, k, 1), { tone: '#f0603c', at: [0, 0, 0.3], late: 0.3 });
  c.cut(moved([[-0.24, 0], [0.94, 0], [0.45, 0.7], [0.48, b], [-0.03, b], [-0.03, 0.7]], off, 0, k, 1), { tone: '#f0603c', at: [0, 0, 0.3], thick: 0.4 });
  c.cut(circle(1.83 * k + off, b + 4.42, 0.16, 8), { tone: '#1c1828', at: [0, 0, 0.3], thick: 0.06, late: 0.3 });
  c.tab(0.2, 2);
}

/** Half of a hedge that a pull tab moves. */
function hedge(c: Cutter, k: number): void {
  const rng = new Random(`hedge ${k}`);
  const tall = DEEP + 7.6;
  c.cut(topiary(tall), { tone: k % 2 ? '#5c9c50' : '#78b454', print: 'veins', ink: 0.55, margin: 0.22, thick: 0.5 });
  c.cut(moved(topiary(tall), 0.35, -0.8, -0.86, 0.97), { tone: '#3c7450', at: [0, 0, -0.7], late: 0.3 });
  for (let i = 0; i < 7; i++) c.cut(star(rng.range(0.42, 0.62), 6, 0.62, rng.range(-1.2, 1.2), 4 + i * 2.8), { tone: pick(['#ff8ab0', '#fff0c8', '#ff6a6a'], i), at: [0, 0, 0.45], thick: 0.12, late: 0.4 });
  c.tab(0, 3.4);
}

// ------------------------------------------------------------------------------- in the air

/** A dart with a deep keel that comes nose first. Its nose is dipped, so that its wings are seen. */
function dart(c: Cutter, k: number): void {
  const [tone, print, stripe] = pick([['#f2dcae', 'squares', '#e8483c'], ['#f6d6a0', 'ruled', '#2f7fd0'], ['#eed8b0', 'words', '#e8862c']] as const, k);
  const nose: Point = [0, -0.5, 3.3];
  const o = { tone, print, ink: 0.9, size: 0.6 } as const;
  for (const side of [-1, 1]) {
    c.facet([nose, [side * 0.22, 0.72, -2.5], [side * 2.62, 1.38, -2.7]], { ...o, light: [0.92, 0.8, 0.98] });
    c.facet([nose, [side * 0.22, 0.72, -2.5], [0, -1.35, -2.3]], { ...o, light: side > 0 ? 0.46 : 0.58 });
    // The second fold along the front of the wing.
    c.facet([nose, [side * 1.34, 1.1, -2.62], [side * 2.62, 1.44, -2.72]], { tone: stripe });
  }
}

/** A folded crane that looks to the right. Its wings lie along the way; the paper of the kind `wing` beats them. */
function crane(c: Cutter, k: number): void {
  const [one, two] = pick([['#ff8a78', 'folk'], ['#ffd268', 'waves'], ['#8ad4e8', 'stars'], ['#f4a0d0', 'dots']] as const, k);
  const o = { tone: one, print: two, ink: 0.7, size: 0.5, thin: 0.45 } as const;
  // Built with the wings to the left and right (x) and the head towards +z; turned later.
  for (const side of [-1, 1]) {
    c.facet([[0, 0.1, 1.5], [side * 4.4, 0.7, 0.1], [0, -0.1, -1.4]], { ...o, light: [1.1, 0.95, 0.85] });
    c.facet([[0, 0.1, 1.5], [side * 0.55, -0.5, 0], [0, -0.1, -1.4], [0, -2.1, 0]], { ...o, light: 0.8 });
    c.facet([[side * 0.28, -0.6, 0.9], [0, 2, 2.7], [0, -0.7, 1.6]], { ...o, light: 0.95 });
    c.facet([[0, 2, 2.7], [side * 0.16, 1.75, 2.8], [0, 1.3, 3.7]], { ...o, light: 1.05 });
    c.facet([[side * 0.28, -0.6, -0.9], [0, 1.2, -3.4], [0, -0.7, -1.6]], { ...o, light: 0.9 });
  }
}

/** A loose page that tumbles in the wind. */
function loose(c: Cutter, k: number): void {
  const n = 7;
  const points: Point[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [u, w] = [i / (n - 1) - 0.5, j / (n - 1) - 0.5];
    points.push([u * 3.6, w * 4.6, 0.9 * Math.sin((u * 1.6 + w * 1.1) * 2.4 + k) - 0.4]);
  }
  c.sheet(points, n, { tone: '#fbf2dc', print: pick(['words', 'music', 'squares'] as const, k), ink: 0.8, size: 0.6, thin: 0.5, uv: (i, j) => [i * 0.6, j * 0.77] });
}

/** A ring of folded paper whose head bites its own tail. `r`: radius of the ring, `t`: half of its thickness. */
export function dragonRing(assets: Assets, r: number, t: number): THREE.Object3D {
  return new THREE.Group().add(
    piece(assets, `dragon_${r}_${t}`, 'still', (c) => {
      const n = c.fine ? 44 : 26;
      const at = (i: number, out: number, z: number): Point => { const a = (i / n) * TAU; return [Math.cos(a) * (r + out), Math.sin(a) * (r + out), z]; };
      for (let i = 0; i < n; i++) {
        // Zigzag folds: every other ridge comes forward.
        const [z0, z1] = i % 2 ? [0.5, -0.4] : [-0.4, 0.5];
        const tone = pick(['#e8483c', '#f06a3c', '#e8483c', '#ffb83c'], Math.floor(i / 2));
        c.facet([at(i, -t, z0 * 0.7), at(i, t, z0), at(i + 1, t, z1), at(i + 1, -t, z1 * 0.7)], { tone, print: 'scales', ink: 0.6, size: 0.4, thin: 0.5, light: i % 2 ? [0.8, 1, 0.8, 0.62] : [0.66, 0.84, 1.12, 0.9] });
        if (i % 2 === 0) c.facet([at(i + 0.3, t - 0.1, 0.1), at(i + 1, t + 0.62, 0), at(i + 1.7, t - 0.1, 0.1)], { tone: '#3fb8a0', thin: 0.4 });
      }
      // The head, and the mane around it.
      const head = moved(turned(DRAGON, 0.1), r + 0.1, 0.4, 0.58);
      const upright = (line: Line): Line => line.map(([x, y]) => [r + (x - r) * 0 + (x - r) * Math.cos(1.5) - y * Math.sin(1.5), (x - r) * Math.sin(1.5) + y * Math.cos(1.5)] as const);
      c.cut(upright(moved(star(2, 11, 0.7), r - 0.7, 0)), { tone: '#ffcf4c', at: [0, 0, 0.55], margin: 0.08, thin: 0.5 });
      c.cut(upright(head), { tone: '#e8483c', print: 'folk', ink: 0.5, size: 0.4, at: [0, 0, 0.8], margin: 0.09 });
      c.cut(upright(circle(r + 0.78, 0.95, 0.26, 9)), { tone: '#fff6d8', at: [0, 0, 1.05], thick: 0.08, glow: 0.4 });
      c.cut(upright(circle(r + 0.84, 0.94, 0.12, 7)), { tone: '#1c1428', at: [0, 0, 1.12], thick: 0.04 });
    }),
  );
}

// --------------------------------------------------------------------------------- the fair

const SAILS = [['#ff5a6a', '#ffd24c'], ['#38c0b8', '#fff0c8'], ['#ff9a3c', '#8a5ae0'], ['#58a8f0', '#ff8ab8']] as const;

/** A pinwheel with four narrow sails, each folded once. `long`: from the pin to the tips, `r`: half of what hits, `turn`: which way it runs. */
export function pinwheel(assets: Assets, k: number, long: number, r: number, turn: number): THREE.Object3D {
  const [one, two] = pick(SAILS, k);
  return new THREE.Group().add(
    piece(assets, `pinwheel_${k % SAILS.length}_${long}_${r}_${turn > 0 ? 1 : 0}`, 'still', (c) => {
      const way = Math.sign(turn) || 1;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU;
        const at = (u: number, w: number, z: number): Point => [Math.cos(a) * u - Math.sin(a) * w * way, Math.sin(a) * u + Math.cos(a) * w * way, z];
        const tone = i % 2 ? one : two;
        // The front edge lies flat, the back edge is folded up towards the player.
        c.facet([at(0.3, 0, 0.1), at(1.5, r * 1.15, 0.1), at(long * 0.86, r * 1.05, 0.05), at(long, 0.15, 0.1)], { tone, print: i % 2 ? 'dots' : 'slant', ink: 0.8, size: 0.4, thin: 0.45, light: [0.9, 1.05, 1.1, 1] });
        c.facet([at(0.3, 0, 0.1), at(long, 0.15, 0.1), at(long * 0.72, -r * 1.1, 0.75), at(1.3, -r * 1.3, 0.95)], { tone: i % 2 ? two : one, thin: 0.45, light: [0.7, 0.92, 1.12, 1] });
        c.facet([at(long * 0.86, r * 1.05, 0.08), at(long * 0.8, r * 1.2, 0.02), at(1.5, r * 1.32, 0.04), at(1.5, r * 1.15, 0.12)], { tone: '#fff6e0' });
      }
      c.cut(star(r * 1.5, 8, 0.72), { tone: '#fff0c0', at: [0, 0, 1.05], margin: 0.08 });
      c.cut(circle(0, 0, r * 0.7, 12), { tone: '#ffb83c', at: [0, 0, 1.3], thick: 0.3, glow: 0.7 });
    }),
  );
}

/** A folded horse of a merry-go-round on its striped pole. The way is at y = 0; `low` is the lowest place that hits. */
function horse(c: Cutter, k: number, low: number): void {
  const [coat, cloth, mane] = pick([['#fdf2e0', '#ff5a78', '#ffc04c'], ['#8ad0e8', '#ffd24c', '#fff2d8'], ['#ffb0c8', '#6a5ad8', '#fff2d8']] as const, k);
  const s = 0.66;
  const y = low + 2.15;
  c.cut(moved(HORSE, 0, y, s), { tone: coat, print: 'folk', ink: 0.3, size: 0.5, margin: 0.12, thick: 0.34 });
  c.cut(moved(cut([[1.1, 0.9], [1.8, 1.9], [2.2, 3.1, 1], [3.1, 3.5, 1], [2.7, 2.4], [2.3, 1.2], [1.8, 0.7]]), 0, y, s), { tone: mane, print: 'hatch', ink: 0.4, at: [0, 0, 0.3], margin: 0.06 });
  c.cut(moved(cut([[-1.5, 1.15, 1], [0.9, 1.15, 1], [1.1, -0.3], [0.6, -0.9, 1], [-0.9, -0.9, 1], [-1.6, -0.2]]), 0, y, s), { tone: cloth, print: 'stars', ink: 0.7, size: 0.3, at: [0, 0, 0.32], margin: 0.09 });
  c.cut(moved(circle(4, 2.2, 0.2, 7), 0, y, s), { tone: '#2c1c38', at: [0, 0, 0.3], thick: 0.05 });
  c.cut([[-0.24, low - 0.5], [0.24, low - 0.5], [0.24, 60], [-0.24, 60]], { tone: '#ffd873', print: 'slant', ink: 1, size: 0.25, at: [0, 0, -0.32], thick: 0.4 });
  c.cut(circle(0, low - 0.6, 0.45, 9), { tone: '#ffb83c', at: [0, 0, -0.3], thick: 0.5, glow: 0.3 });
}

/** The straw a pinwheel turns on; `tall` above the page. */
function stick(c: Cutter, tall: number): void {
  for (const a of [0, TAU / 4]) c.cut([[-0.42, 0], [0.42, 0], [0.42, tall], [-0.42, tall]], { tone: '#fff4e0', print: 'slant', ink: 1, size: 0.6, leaf: a, thick: 0.5, margin: 0.06 });
  c.tab(0, 2.6);
}

// -------------------------------------------------------------------------------- the night

/** A black spruce; `tall` above the page. */
function blackpine(c: Cutter, k: number, tall: number): void {
  const rng = new Random(`blackpine ${k}`);
  c.cut(spruce(8.8, tall, 6, 0.08, rng), { ...NIGHT_CARD, holes: [0.3, 0.46, 0.62, 0.76].map((t, i) => star(0.5 - i * 0.06, 5, 0.45, (i % 2 ? 0.5 : -0.5) * (1 - t), tall * t)), knee: tall * 0.5 });
  c.cut(spruce(8.2, tall * 0.97, 6, 0.08, rng), { ...NIGHT_CARD, margin: 0.16, leaf: TAU / 4, late: 0.3, knee: tall * 0.5 });
  c.cut(circle(0, tall * 0.52, tall * 0.13, 12), { ...EMBER, tone: '#ffb850', glow: 1.1, at: [0, 0, -0.3], late: 0.3 });
  c.tab(0, 2.6, '#1a2038');
}

/** The upper or the lower jaw of a wolf as large as a house, from the left; mirrored for the right. */
function wolf(c: Cutter, upper: boolean): void {
  if (upper) {
    c.cut(WOLF, { ...NIGHT_CARD, margin: 0.34, thick: 0.4, holes: [cut([[-14.4, 3.5, 1], [-12.6, 3.3], [-11.9, 3.9, 1], [-13.2, 4.6]])] });
    c.cut(circle(-13.1, 3.8, 1.5, 12), { ...EMBER, at: [0, 0, -0.4] });
    c.cut(circle(-12.9, 3.9, 0.42, 8), { tone: '#080a12', at: [0, 0, -0.15], thick: 0.1 });
    c.cut(circle(3, 1.6, 0.5, 9), { ...EMBER, tone: '#cfe4ff', glow: 0.5, at: [0, 0, 0.3], thick: 0.1 });
  } else {
    c.cut(WOLF_JAW, { ...NIGHT_CARD, margin: 0.3, thick: 0.4 });
    // His tongue is tissue paper.
    c.cut(cut([[-13, 0.2], [-8, 0.7], [-3, 0.6], [0.4, 1], [0.9, 1.7], [-0.6, 1.9], [-4, 1.4], [-9, 1.5], [-13, 1.2]]), { tone: '#ff5a5a', glow: 0.75, thin: 1, at: [0, 0, -0.35], thick: 0.16 });
  }
  // They are figures of a shadow theatre: sticks hold them from below.
  for (const x of upper ? [-24, -19] : [-15.5]) c.cut([[x - 0.18, -26], [x + 0.18, -26], [x + 0.18, upper ? -4 : -1], [x - 0.18, upper ? -4 : -1]], { ...NIGHT_CARD, margin: 0.09, at: [0, 0, -0.5] });
}

/** A link of the winding dragon, about its middle; it flies to the right. `link` 0 = head, 8 = tail. */
function serpent(c: Cutter, link: number): void {
  const rim = { ...NIGHT_CARD, margin: 0.16, edge: '#a8ffd8' } as const;
  if (link === 0) {
    c.cut(moved(DRAGON, -0.44, 0.05, 0.65), rim);
    c.cut(circle(0.35, 0.47, 0.28, 9), { ...EMBER, at: [0, 0, 0.25], thick: 0.08 });
    for (const [i, a] of [0.5, 0.1, -0.35].entries()) c.cut(moved(turned(cut([[0, -0.2, 1], [0.7, -0.12], [1.3 - i * 0.2, 0.16, 1], [0.7, 0.26], [0, 0.2, 1]]), a), 1.5, -0.68), { tone: pick(['#ff7a3c', '#ffc04c', '#ff9a4c'], i), glow: 1.2, thin: 1, own: true, at: [0, 0, -0.2 - i * 0.1], thick: 0.1 });
  } else if (link === 8) {
    c.cut(cut([[1.7, -0.7, 1], [1.7, 0.75, 1], [0.8, 0.95], [0.2, 1.7, 1], [-1, 1.65], [-2.15, 1.2, 1], [-1.6, 0.1], [-2.2, -1.1, 1], [-1, -1.6], [0.2, -1.65, 1], [0.8, -0.9]]), rim);
  } else {
    const r = 1.5 - Math.max(0, link - 4) * 0.1;
    c.cut(cut([[-1.7, -r * 0.5], [-0.8, -r * 0.98], [0.8, -r * 0.98], [1.7, -r * 0.5], [1.7, r * 0.5], [0.9, r * 0.9, 1], [0.1, r * 1.75, 1], [-0.7, r * 0.9, 1], [-1.7, r * 0.5]]), { ...rim, holes: [circle(0, 0, r * 0.5, 10)] });
    c.cut(circle(0, 0, r * 0.62, 10), { ...EMBER, tone: '#58e8b0', glow: 0.8, thin: 1, at: [0, 0, -0.3], thick: 0.1 });
  }
  if (link % 3 === 0) c.cut([[-0.09, -24], [0.09, -24], [0.09, -0.8], [-0.09, -0.8]], { ...rim, margin: 0.05, at: [0, 0, -0.45] });
}

/** A rabbit in the middle of a leap. */
function hare(c: Cutter): void {
  const rim = { ...NIGHT_CARD, margin: 0.2, edge: '#ffe0f0' } as const;
  c.cut(RABBIT, { ...rim, holes: [circle(2.9, 0.95, 0.24, 9), moved(leaf(2.3, 0.6), 1.65, 2.8)] });
  c.cut([[1, 2.6], [2.4, 2.6], [2.4, 5.4], [1, 5.4]], { ...EMBER, tone: '#ff9ac0', glow: 0.8, at: [0, 0, -0.3], thick: 0.08 });
  c.cut(circle(2.9, 0.95, 0.5, 9), { ...EMBER, at: [0, 0, -0.3], thick: 0.08 });
  c.cut(circle(-3.65, 0.15, 0.72, 10), { ...EMBER, tone: '#fff4e8', glow: 0.75, at: [0, 0, 0.3], thick: 0.12 });
  c.cut([[-0.1, -26], [0.1, -26], [0.1, -1.6], [-0.1, -1.6]], { ...rim, margin: 0.05, at: [0, 0, -0.4] });
}

// ------------------------------------------------------------------------------- the table

const RECIPES: Readonly<Record<string, Recipe>> = {
  papertree: { kind: 'hit', foot: true, shade: true, make: (c, e, k, { trees }) => wayTree(c, k, e.radius, DEEP, pick(trees, k)) },
  bloom: { kind: 'hit', foot: true, shade: true, make: (c, e, k, { flowers }) => bloom(c, k, e.radius, DEEP, e.high, ...pick(flowers, k)) },
  mound: { kind: 'hit', foot: true, shade: true, make: (c, e, k, world) => mound(c, k, DEEP + e.high, world) },
  cloudlet: { kind: 'drop', make: (c, e, k) => cloudlet(c, k, e.low) },
  bough: { kind: 'hit', foot: true, shade: true, make: (c, e, k, world) => bough(c, k, DEEP + e.baseY, e.radius, world) },
  garland: { kind: 'hit', foot: true, shade: true, make: (c, e, k) => garland(c, k, DEEP + e.baseY) },
  washing: { kind: 'hit', foot: true, shade: true, make: (c, e, k) => washing(c, k, DEEP + e.baseY) },
  scarecrow: { kind: 'hit', foot: true, shade: true, make: (c, e) => guard(c, DEEP + e.high) },
  stork: { kind: 'hit', foot: true, shade: true, make: (c, e) => wader(c, DEEP + e.high) },
  hedge: { kind: 'hit', foot: true, shade: true, make: (c, _e, k) => hedge(c, k) },
  plane: { kind: 'still', make: (c, _e, k) => dart(c, k) },
  crane: { kind: 'wing', make: (c, _e, k) => crane(c, k) },
  loose: { kind: 'still', make: (c, _e, k) => loose(c, k) },
  horse: { kind: 'drop', make: (c, e, k) => horse(c, k, e.low) },
  stick: { kind: 'hit', foot: true, shade: true, make: (c, e) => stick(c, DEEP + e.high) },
  blackpine: { kind: 'hit', foot: true, make: (c, e, k) => blackpine(c, k, DEEP + e.high) },
  wolf: { kind: 'still', make: (c, e) => wolf(c, e.baseY > 0) },
  rabbit: { kind: 'still', make: (c) => hare(c) },
};

/** The model of an obstacle in the colours of its world, or `null` if it is not of paper. `link`: its place in a row of things that belong together. */
export function thing(assets: Assets, e: Entity, theme: string, world: World, link: number): THREE.Object3D | null {
  if (e.look === 'serpent') {
    const mesh = piece(assets, `serpent_${link}`, 'still', (c) => serpent(c, link));
    if ((e.cross?.x ?? 0) < e.baseX) mesh.scale.x = -1;
    const holder = new THREE.Group().add(mesh);
    holder.userData.gait = 'still';
    return holder;
  }
  const recipe = RECIPES[e.look];
  if (!recipe) return null;
  const { kind, foot, shade, make } = recipe;
  const k = e.id % 3;
  const name = `${e.look}_${theme}_${k}_${e.radius}_${e.baseY}_${e.low}_${e.high}`;
  const mesh = piece(assets, name, kind, (c) => make(c, e, k, world));
  const holder = new THREE.Group().add(mesh);
  if (foot) mesh.position.y = -DEEP - e.baseY;
  if (shade) {
    const dark = new THREE.Mesh(mesh.geometry, paper(kind, true));
    dark.position.copy(mesh.position);
    dark.renderOrder = 2;
    holder.add(dark);
  }
  // Which way it looks.
  const across = Math.sign((e.cross?.x ?? 0) - e.baseX);
  if (e.look === 'wolf' && e.high > 50) mesh.scale.x = -1;
  if (e.look === 'rabbit') mesh.scale.set(across < 0 ? -0.9 : 0.9, 0.92, 1);
  if (e.look === 'crane') mesh.rotation.set(0.24, across * 1.02, 0);
  if (e.look === 'plane') mesh.rotation.x = 0.16;
  if (kind === 'still' || kind === 'wing') holder.userData.gait = e.look === 'loose' ? 'sway' : 'still';
  return holder;
}
