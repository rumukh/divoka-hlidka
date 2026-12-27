import type * as THREE from 'three';

import { fbm } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import type { Point } from '../mesher';
import { type Cutter, fold, type Model } from './paper-kit';
import type { Print } from './paper-print';
import { both, circle, cloud, crescent, cut, type Dot, type Feature, grass, heart, HEDGEHOG, hill, leaf, type Line, moved, OWL, petal, type Place, poplar, puff, SNAIL, spruce, star, trunk, turned } from './paper-shapes';

/** Everything that decorates the paper worlds: grass, hills, trees, flowers, clouds on strings. The foot of a model is at y = 0, its front looks to +Z. */

type Tone = THREE.ColorRepresentation;
const TAU = Math.PI * 2;
/** Sheets that get their colour from the place where they stand. */
const PALE = '#ffffff';
const pick = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length] as T;

// ---------------------------------------------------------------------------- the ground

/** A strip of grass, 46 wide, that begins at x = 0 and goes on to the right. */
export const grassRow = (assets: Assets, k: number): Model =>
  fold(assets, `grass_${k}`, (c) => {
    const rng = new Random(`grass ${k}`);
    c.cut(grass(0, 46, 1.4 + (k % 3) * 0.4, 3.4 + (k % 4) * 0.7, k % 2 ? 1.05 : 1.5, rng), { tone: PALE, print: pick(['hatch', 'plain', 'veins'] as const, k), ink: 0.34, thick: 0.24, shade: [0.72, 1.12] });
    c.tab(8, 7).tab(30, 9);
  });

const SCENES: readonly (readonly Feature[])[] = [['spruce', 'spruce', 'house', 'tree', 'spruce'], ['church', 'house', 'house', 'tree'], ['mill', 'fence', 'tree', 'tree'], ['spruce', 'spruce', 'spruce', 'spruce', 'tree', 'spruce'], ['tree', 'house', 'fence', 'spruce'], []];

/** A hill beside the way, 150 wide: low at x = 0, it rises to the right. Houses and trees are cut out of the same sheet. */
export const hillSide = (assets: Assets, k: number, tall: number, print: Print = 'hatch'): Model =>
  fold(assets, `hill_${k}_${tall}_${print}`, (c) => {
    const rng = new Random(`hill ${k} ${tall}`);
    const top = (x: number): number => Math.max(0.6, tall * (0.1 + 0.9 * Math.sin(Math.min(1, x / 118) * Math.PI * 0.5) ** 1.15) * (1 + 0.34 * fbm(x * 0.022 + k * 3.7, k, 0, 2)) + 1.4 * fbm(x * 0.09, k * 5, 1, 2));
    const signs = pick(SCENES, k).map((kind, i, all) => ({ kind, x: 16 + ((i + rng.range(0.2, 0.8)) / all.length) * 112, size: rng.range(5, 8.5) * (0.7 + tall / 60) }));
    c.cut(hill(0, 150, top, signs, 5), { tone: PALE, print, ink: 0.3, size: 1.6, thick: 0.4, shade: [0.7, 1.12] });
    c.tab(20, 14).tab(56, 16);
  });

// ------------------------------------------------------------------------------ the trees

/** Colours of a tree: its crown, the paper behind it, its trunk. */
export interface TreeLook {
  crown: Tone;
  inner: Tone;
  bark: Tone;
  print?: Print;
}

/** Holes in a crown: hearts, leaves, moons. Light shines through them. */
function holes(kind: number, r: number, rng: Random, count: number, y: number, squash = 1): Line[] {
  const out: Line[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + rng.range(-0.2, 0.2);
    const [x, h] = [Math.cos(a) * r, y + Math.sin(a) * r * squash];
    const size = rng.range(0.75, 1.1);
    out.push(moved(kind === 0 ? turned(leaf(2.6, 1.2), a - Math.PI / 2) : kind === 1 ? heart(0.9) : kind === 2 ? circle(0, 0, 0.75, 9) : star(1.1), x, h, size));
  }
  return out;
}

export type TreeShape = 'round' | 'layers' | 'poplar' | 'spruce';
/** The paper behind the crown is darker than the crown. */
const BEHIND = '#a394b4';
const BARKS = ['#6a4a5c', '#eadfca', '#7c5a58', '#5c4868'] as const;

/** A tree of three sheets put into one another, 30 high. Its crown gets its colour where it stands. */
export const tree = (assets: Assets, shape: TreeShape, k: number): Model =>
  fold(assets, `tree_${shape}_${k}`, (c) => {
    const rng = new Random(`tree ${shape} ${k}`);
    const tall = 30;
    const print = pick(['folk', 'veins', 'dots', 'waves', 'hemp', 'hatch', 'stars'] as const, k + (shape === 'layers' ? 3 : shape === 'spruce' ? 5 : 0));
    if (shape === 'poplar' || shape === 'spruce') {
      const wide = tall * (shape === 'poplar' ? 0.27 : 0.5);
      for (const [i, a] of [0, TAU / 6, TAU / 3].entries()) {
        const line = shape === 'poplar' ? poplar(wide, tall) : spruce(wide, tall, 4 + (k % 3), 0.1, rng);
        c.cut(line, { tone: i ? BEHIND : PALE, print, ink: 0.4, leaf: a, margin: i ? 0 : 0.26, late: i * 0.3, knee: tall * 0.52, ...(i === 0 && shape === 'poplar' ? { holes: [0.3, 0.44, 0.58, 0.7].map((t, n) => moved(leaf(1.7, 0.8), (n % 2 ? 0.5 : -0.5) * wide * 0.18, tall * t)) } : {}) });
      }
      c.tab(0, wide * 0.5);
      return;
    }
    const [w, h, middle] = [tall * 0.6, tall * 0.56, tall * 0.7];
    const stem = trunk(tall * 0.028, tall * 0.62, rng);
    for (const [i, a] of [0, TAU / 4].entries()) c.cut(stem, { tone: pick(BARKS, k), own: true, print: k % 2 ? 'birch' : 'grain', ink: 0.55, leaf: a, late: i * 0.4 });
    if (shape === 'layers') {
      // Three clouds of leaves, one before the other.
      for (const [i, [x, y, s]] of ([[0, 0.1, 1], [-0.24, -0.16, 0.66], [0.25, -0.1, 0.6]] as const).entries())
        c.cut(puff(w * s, h * s, 8, rng, middle + y * h), { tone: i ? PALE : BEHIND, print, ink: 0.4, at: [x * w, 0, 0.5 + i * 0.55], margin: 0.28, late: 0.3 + i * 0.3, knee: tall * 0.45, ...(i ? {} : { holes: holes(k % 4, h * 0.36, rng, 5, middle + y * h + 1) }) });
      c.cut(puff(w * 0.9, h * 0.9, 9, rng, middle), { tone: BEHIND, leaf: TAU / 4, late: 0.8, knee: tall * 0.45 });
    } else {
      c.cut(puff(w, h, 10, rng, middle), { tone: PALE, print, ink: 0.4, margin: 0.28, knee: tall * 0.45, holes: [...holes(k % 4, h * 0.31, rng, 6, middle, 0.95), circle(0, middle, h * 0.075, 9)] });
      for (const [i, a] of [TAU / 6, TAU / 3].entries()) c.cut(puff(w * 0.96, h * 0.96, 10, rng, middle), { tone: BEHIND, leaf: a, late: 0.4 + i * 0.3, knee: tall * 0.45 });
    }
    c.tab(0, tall * 0.16);
  });

/** A tree of honeycomb paper that opens like a fan and shines from inside, 24 high. */
export const combTree = (assets: Assets, k: number): Model =>
  fold(assets, `comb_${k}`, (c) => {
    const tall = 24;
    const r = tall * pick([0.24, 0.17, 0.27] as const, k);
    const [low, high] = [tall * 0.3, tall];
    const rows = c.fine ? 13 : 7;
    const outline = Array.from({ length: rows }, (_, i): Place => {
      const t = i / (rows - 1);
      const round = k % 3 === 1 ? Math.sin(Math.PI * t ** 0.62) * (1 - t * 0.35) : k % 3 === 2 ? Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.07)) ** 0.7 : Math.sin(Math.PI * t) ** 0.62;
      return [Math.max(0.02, r * round), low + (high - low) * t];
    });
    c.comb(outline, c.fine ? 26 : 14, { tone: PALE, thin: 0.8, glow: 0.22, late: 0.2 });
    for (const a of [0, TAU / 4]) c.cut(trunk(tall * 0.03, tall * 0.42, new Random(`comb ${k}`)), { tone: pick(BARKS, k), own: true, print: 'grain', ink: 0.5, leaf: a });
    c.tab(0, tall * 0.14);
  });

/**
 * A tree in the way: its trunk is as thick as what hits, all the way up, and the crown spreads above the
 * hero. `foot`: how far the way lies above the page.
 */
export const wayTree = (c: Cutter, k: number, r: number, foot: number, look: TreeLook): void => {
  const rng = new Random(`way ${k}`);
  const tall = foot + 23;
  const { crown, inner, bark } = look;
  const stem = trunk(r, tall - 6, rng);
  for (const [i, a] of [0, TAU / 6, TAU / 3].entries()) c.cut(stem, { tone: bark, print: pick(['birch', 'grain'] as const, k), ink: 0.7, leaf: a, late: i * 0.35, knee: foot * 0.94, margin: i ? 0 : 0.2 });
  const middle = foot + 15.4;
  for (const [i, [x, y, s]] of ([[0, 1.5, 1], [-5.6, -1.6, 0.62], [5.4, -0.8, 0.66]] as const).entries())
    c.cut(puff(19 * s, 13 * s, 9, rng, middle + y), { tone: i ? crown : inner, print: 'veins', ink: 0.5, at: [x, 0, 0.5 + i * 0.6], margin: 0.28, late: 0.4 + i * 0.3, knee: foot * 0.94, ...(i ? {} : { holes: holes(k % 4, 4, rng, 6, middle + y + 1) }) });
  c.cut(puff(16, 12, 9, rng, middle + 1), { tone: inner, leaf: TAU / 4, late: 0.9, knee: foot * 0.94 });
  // A twig with a few leaves, still in the picture.
  for (const side of [-1, 1]) {
    const y = foot + (side > 0 ? 5.6 : 7.2);
    c.cut(cut([[side * r * 0.6, y - 0.4, 1], [side * (r + 2.4), y + 0.9], [side * (r + 3.6), y + 2, 1], [side * (r + 2.2), y + 1.5], [side * r * 0.6, y + 0.5, 1]]), { tone: bark, late: 0.6, knee: foot * 0.94 });
  }
  c.tab(0, r * 3.4, '#f4ecd8', 1.8);
};

// ----------------------------------------------------------------------------- the flowers

/** A head of petals around a middle, that opens like a fan. It looks at the player. */
export function blossom(c: Cutter, x: number, y: number, z: number, r: number, petals: number, tone: Tone, heartTone: Tone, late = 0.4): void {
  for (const [ring, size] of [1, 0.64].entries()) {
    for (let i = 0; i < petals; i++) {
      const a = ((i + ring * 0.5) / petals) * TAU;
      c.cut(turned(petal(r * size, r * size * (6.6 / petals), c.fine ? 3 : 2), a), { tone, at: [x, y, z + ring * 0.4 + (i % 2) * 0.12], thin: 0.4, late: late + 0.5 * (i / petals), margin: r * 0.035, thick: 0.14, shade: ring ? [0.92, 1.14] : [0.66, 1] });
    }
  }
  c.cut(circle(0, 0, r * 0.24, 11), { tone: heartTone, own: true, print: 'dots', ink: 0.7, size: 0.2, at: [x, y, z + 0.8], thick: 0.4, glow: 0.12, late });
}

const HEARTS = ['#ffd76a', '#c8643c', '#fff0b0', '#ffb03c', '#ffe27a', '#e8704a'] as const;
const GREENS = ['#2f8f70', '#3a9a78', '#2a8478', '#4aa07c'] as const;

/** Flowers for the meadow, 5 to 9 high. Their petals get their colour where they stand. */
export const flower = (assets: Assets, k: number): Model =>
  fold(assets, `flower_${k}`, (c) => {
    const tall = 5.4 + (k % 4) * 1.2;
    const lean = pick([0.5, -0.4, 0.3, -0.6] as const, k);
    const green = { tone: pick(GREENS, k), own: true } as const;
    c.cut(cut([[-0.14, 0, 1], [0.14, 0, 1], [0.2 + lean * 0.3, tall * 0.5], [lean + 0.1, tall, 1], [lean - 0.1, tall, 1], [lean * 0.3 - 0.1, tall * 0.5]]), green);
    for (const side of [-1, 1]) c.cut(moved(turned(leaf(tall * 0.5, tall * 0.17), side * -0.9), 0, tall * (0.12 + (side > 0 ? 0.1 : 0))), { ...green, print: 'veins', ink: 0.5, at: [0, 0, 0.2 * side], late: 0.4 });
    if (k % 3 === 1) {
      // A tulip: three petals, one before the other.
      for (const [i, a] of [-0.42, 0.42, 0].entries()) c.cut(turned(petal(tall * 0.44, tall * 0.25), a), { tone: PALE, at: [lean, tall - 0.2, i * 0.25], thin: 0.4, margin: 0.12, late: 0.5 + i * 0.2, shade: [0.62, 1.08] });
    } else blossom(c, lean, tall, 0.2, tall * 0.34, k % 2 ? 7 : 9, PALE, pick(HEARTS, k));
    c.tab(0, 2.2);
  });

/** A flower as large as a house, in the way: its head ends at `top`, `r` is what hits. The way lies `foot` above the page. */
export function bloom(c: Cutter, k: number, r: number, foot: number, top: number, tone: Tone, heartTone: Tone, green: Tone): void {
  const y = foot + top - r;
  for (const [i, a] of [0, TAU / 4].entries()) c.cut(cut(both([[0.62, 0, 1], [0.4, 1.4], [0.34, y * 0.5], [0.42, y, 1]])), { tone: green, print: 'veins', ink: 0.4, leaf: a, late: i * 0.3 });
  for (const [i, [side, at, long]] of ([[1, 0.16, 7.6], [-1, 0.3, 7], [1, 0.5, 4.8]] as const).entries()) c.cut(moved(turned(leaf(long, long * 0.32), side * -(0.62 + i * 0.1)), side * 0.2, y * at), { tone: green, print: 'veins', ink: 0.6, at: [0, 0, 0.25 * side], margin: 0.2, late: 0.3 + i * 0.25, thin: 0.4 });
  blossom(c, 0, y, 0.2, r * 1.42, k % 2 ? 8 : 10, tone, heartTone, 0.3);
  // Behind the head one more ring of green tips.
  c.cut(moved(star(r * 1.1, 8, 0.6), 0, y), { tone: green, at: [0, 0, -0.35], late: 0.2 });
  c.tab(0, 4, '#f4ecd8', 1.6);
}

// ------------------------------------------------------------------------ on strings, from above

/** A cloud of tissue paper with a thread, its middle at the origin. */
export const hungCloud = (assets: Assets, k: number, w: number, tone: Tone, inner: Tone): Model =>
  fold(assets, `cloud_${k}_${w}_${String(tone)}`, (c) => {
    const rng = new Random(`cloud ${k}`);
    const h = w * 0.36;
    c.cut(moved(cloud(w, h, 6, rng), 0, -h * 0.5), { tone, thin: 0.8, margin: 0.26, print: pick(['plain', 'waves', 'plain', 'dots'] as const, k), ink: 0.3, at: [0, 0, 0] });
    c.cut(moved(cloud(w * 0.62, h * 0.66, 5, rng), w * 0.14, -h * 0.62), { tone: inner, thin: 0.7, margin: 0.24, at: [0, 0, 1.1], late: 0.4 });
    for (const x of [-w * 0.26, w * 0.24]) c.thread([x, h * 0.3, 0], [x, 70, 0], 0.045);
  });

/** Stars and moons that hang on a thread, one below the other. */
export const hungStars = (assets: Assets, k: number, tone: Tone): Model =>
  fold(assets, `stars_${k}_${String(tone)}`, (c) => {
    const rng = new Random(`stars ${k}`);
    let y = 0;
    for (let i = 0; i < 2 + (k % 2); i++) {
      const r = rng.range(0.8, 1.5);
      const line = k % 3 === 2 && i === 0 ? crescent(r * 1.3) : star(r, 5, 0.46);
      c.cut(line, { tone, at: [0, y, 0], glow: 0.55, thin: 0.8, margin: 0.12, thick: 0.16 });
      c.cut(line, { tone, at: [0, y, 0], leaf: TAU / 4, glow: 0.55, thin: 0.8, thick: 0.16, late: 0.5 });
      y += rng.range(4, 7);
    }
    c.thread([0, 0, 0], [0, 80, 0], 0.04);
  });

// ----------------------------------------------------------------------------- little ones

/** Small company on the page: hedgehog, snail, mushrooms, an owl on a stump. */
export const small = (assets: Assets, kind: 'hedgehog' | 'snail' | 'mushroom' | 'stump'): Model =>
  fold(assets, `small_${kind}`, (c) => {
    if (kind === 'hedgehog') {
      c.cut(HEDGEHOG, { tone: '#8a5a44', print: 'hatch', ink: 0.8, margin: 0.14 });
      c.cut(cut([[1.2, 0.2, 1], [2.4, 0.15], [3.2, 0.5], [4.05, 0.85], [4.0, 1.02], [3.1, 1.36], [2.3, 1.5], [1.4, 1.1]]), { tone: '#f0c89c', at: [0, 0, 0.35], late: 0.3 });
      c.cut(circle(2.95, 1.02, 0.17, 8), { tone: '#1c1420', at: [0, 0, 0.6], thick: 0.1, late: 0.3 });
      c.cut(circle(0.1, 3.5, 0.72, 11), { tone: '#e04848', at: [0, 0, 0.3], margin: 0.1, late: 0.7 });
      c.tab(0, 4);
    } else if (kind === 'snail') {
      c.cut(SNAIL, { tone: '#d8b48c', margin: 0.13 });
      const spiral = Array.from({ length: 40 }, (_, i): Point => { const t = i / 39; const a = t * TAU * 2.4; const r = 1.45 * (1 - t * 0.92); return [-0.35 + Math.cos(a) * r, 1.95 + Math.sin(a) * r, 0.4]; });
      spiral.slice(1).forEach((q, i) => {
        const p = spiral[i] as Point;
        c.facet([[p[0], p[1], 0.25], [q[0], q[1], 0.25], [q[0], q[1], 0.95], [p[0], p[1], 0.95]], { tone: i % 8 < 4 ? '#e8743c' : '#f4b05c', thin: 0.5 });
      });
      c.tab(0, 4);
    } else if (kind === 'mushroom') {
      for (const [x, s, tone] of [[0, 1, '#d83c4c'], [2.4, 0.62, '#e8703c'], [-2, 0.5, '#d83c4c']] as const) {
        c.cut(moved(cut(both([[0.55, 0, 1], [0.42, 1.3], [0.4, 2.6, 1]])), x, 0, s), { tone: '#f6ead0', at: [0, 0, -0.2] });
        c.cut(moved(cut([[-1.7, 2.3, 1], [1.7, 2.3, 1], [1.6, 3.3], [0.9, 4.2], [0, 4.5], [-0.9, 4.2], [-1.6, 3.3]] as readonly Dot[]), x, 0, s), { tone, print: 'dots', ink: 0.95, size: 0.55, margin: 0.1, late: 0.4, glow: 0.06 });
      }
      c.tab(0, 3);
    } else {
      c.cut(cut([[-1.9, 0, 1], [1.9, 0, 1], [1.35, 0.9], [1.3, 3, 1], [-1.3, 3, 1], [-1.35, 0.9]]), { tone: '#a87850', print: 'grain', ink: 0.9, margin: 0.14 });
      owl(c, 0, 3, 0.4, 1);
      c.tab(0, 3);
    }
  });

/** An owl of three papers, sitting at a place. */
export function owl(c: Cutter, x: number, y: number, z: number, s: number, tone: Tone = '#7a5a8c'): void {
  c.cut(moved(OWL, 0, 0, s), { tone, print: 'scales', ink: 0.7, size: 0.4, at: [x, y, z], margin: 0.1 * s, late: 0.5 });
  c.cut(moved(cut(both([[0, 0.3], [0.62, 0.6], [0.6, 1.3], [0, 1.5]])), 0, 0, s), { tone: '#ecd8b8', print: 'scales', ink: 0.5, size: 0.3, at: [x, y, z + 0.22], thick: 0.12, late: 0.5 });
  for (const side of [-1, 1]) {
    c.cut(circle(side * 0.46 * s, 2.02 * s, 0.42 * s, 11), { tone: '#ffe27a', at: [x, y, z + 0.3], thick: 0.1, glow: 0.9, late: 0.5 });
    c.cut(circle(side * 0.42 * s, 2.0 * s, 0.2 * s, 8), { tone: '#120c18', at: [x, y, z + 0.4], thick: 0.06, late: 0.5 });
  }
  c.cut(moved([[-0.13, 1.8], [0, 1.45], [0.13, 1.8]], 0, 0, s), { tone: '#f09a3c', at: [x, y, z + 0.42], thick: 0.1, late: 0.5 });
}
