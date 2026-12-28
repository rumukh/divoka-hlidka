import type * as THREE from 'three';

import { fbm } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import type { Point } from '../mesher';
import { type Cutter, fold, type Model, type Sheet } from './paper-kit';
import type { Print } from './paper-print';
import { ARROW, bat, both, circle, cut, DEER, grass, heart, hill, leaf, type Line, moved, puff, SOLDIER, spruce, star, trunk, turned } from './paper-shapes';

/** What decorates the cutting room of the captain, all of cardboard, and the garden on pull tabs. */

type Tone = THREE.ColorRepresentation;
const TAU = Math.PI * 2;
/** Sheets that get their colour from the place where they stand. */
const PALE = '#ffffff';
const pick = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length] as T;
const box = (x0: number, y0: number, x1: number, y1: number): Line => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** A round thing that stands upright: rows of [height, radius]. */
export function drum(c: Cutter, at: Point, rows: readonly (readonly [number, number])[], sides: number, o: Pick<Sheet, 'tone' | 'print' | 'ink' | 'size' | 'thin' | 'glow' | 'late' | 'own'>): void {
  const wide = sides + 1;
  const points: Point[] = [];
  for (const [y, r] of rows) for (let i = 0; i < wide; i++) { const a = (i / sides) * TAU; points.push([at[0] + Math.sin(a) * r, at[1] + y, at[2] + Math.cos(a) * r]); }
  const r0 = rows[0]?.[1] ?? 1;
  c.sheet(points, wide, { ...o, uv: (i, j) => [(i / sides) * TAU * r0, (rows[j] as readonly [number, number])[0]] });
}

// ------------------------------------------------------------------------- the cutting room

/** A hill of corrugated cardboard, 150 wide, low at x = 0. A pencil has drawn on it what somebody wanted to cut out. */
export const boardHill = (assets: Assets, k: number, tall: number): Model =>
  fold(assets, `board_${k}_${tall}`, (c) => {
    const top = (x: number): number => Math.max(0.8, tall * (0.12 + 0.88 * Math.sin(Math.min(1, x / 112) * Math.PI * 0.5)) + Math.round(2.4 * fbm(x * 0.05 + k * 3.1, k, 3, 2) * 2) * 0.8);
    c.cut(hill(0, 150, top, [], 9), { tone: PALE, print: 'board', ink: 0.55, size: 1.8, board: true, shade: [0.66, 1.1] });
    // Lines of a pencil, not rubbed out: a tree, a house.
    const line = { tone: '#f8f0dc', own: true, at: [0, 0, 0.62] as Point, thick: 0.04, late: 0.4 };
    for (let i = 0; i < 3; i++) {
      const x = 30 + i * 30 + (k % 3) * 5;
      const h = top(x) * 0.62;
      const shape = i % 2 ? [[-0.4, 0], [0.4, 0], [0.4, 0.5], [0, 0.95], [-0.4, 0.5]] as const : [[-0.05, 0], [0.05, 0], [0.05, 0.25], [0.4, 0.3], [0.2, 0.55], [0.3, 0.58], [0, 1], [-0.3, 0.58], [-0.2, 0.55], [-0.4, 0.3], [-0.05, 0.25]] as const;
      const outer = shape.map(([a, b]) => [x + a * h, 1.5 + b * h] as const);
      c.cut(outer, { ...line, holes: [shape.map(([a, b]) => [x + a * h * 0.94, 1.5 + (b * 0.94 + 0.025) * h] as const)] });
    }
    c.tab(26, 14, '#d8b888').tab(64, 16, '#d8b888');
  });

/** A sheet from which something has been cut out; the light behind it shines through. */
export const standee = (assets: Assets, k: number): Model =>
  fold(assets, `standee_${k}`, (c) => {
    const rng = new Random(`standee ${k}`);
    const gaps: readonly Line[] = [moved(spruce(11, 19, 4, 0.12, rng), 0, 2.6), moved(DEER, -0.6, 7, 1.35), moved(bat(15), 0, 13), moved(heart(6.4), 0, 13), moved(puff(12, 11, 8, rng, 14), 0, 0)];
    const gap = pick(gaps, k);
    c.cut(box(-9.4, 0, 9.4, 25), { tone: PALE, print: pick(['squares', 'dots', 'ruled', 'stars', 'stripes'] as const, k), ink: 0.55, holes: [gap], margin: 0.34, thick: 0.4 });
    // What was in the hole lies in front of it.
    c.lay(moved(gap, 1.5, -26, 0.8), { tone: PALE, print: 'plain', own: true });
    c.tab(-5, 5).tab(5, 5);
  });

/** A roll of sticky tape as large as a house, standing on its edge. */
export const tape = (assets: Assets, k: number): Model =>
  fold(assets, `tape_${k}`, (c) => {
    const [R, r, w] = [8, 4.6, 2.2];
    const n = c.fine ? 30 : 16;
    const print = pick(['slant', 'dots', 'stripes', 'checks'] as const, k);
    const ring = (radius: number, z0: number, z1: number, tone: Tone, own: boolean): void => {
      const points: Point[] = [];
      for (const z of [z0, z1]) for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; points.push([Math.cos(a) * radius, R + Math.sin(a) * radius, z]); }
      c.sheet(points, n + 1, { tone, own, print: own ? 'plain' : print, ink: 0.9, size: 0.8, uv: (i, j) => [(i / n) * TAU * radius, j * 4.4] });
    };
    ring(R, -w, w, PALE, false);
    ring(r, -w, w, '#c89a68', true);
    const side = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return [Math.cos(a) * R, R + Math.sin(a) * R] as const; });
    const hole = side.map(([x, y]) => [x * (r / R), R + (y - R) * (r / R)] as const);
    const inner = side.map(([x, y]) => [x * ((r + 0.7) / R), R + (y - R) * ((r + 0.7) / R)] as const);
    for (const z of [w, -w]) {
      c.cut(side, { tone: PALE, holes: [inner], at: [0, 0, z], thick: 0.05, shade: [0.72, 1.02] });
      c.cut(inner, { tone: '#d8ac78', own: true, holes: [hole], at: [0, 0, z], thick: 0.05 });
    }
    // Its loose end lies on the page.
    c.sheet([[2, 0.3, -w], [2, 0.3, w], [9, 0.12, -w], [9, 0.12, w], [15, 0.5, -w], [15, 0.5, w]], 2, { tone: PALE, print, ink: 0.9, size: 0.8, uv: (i, j) => [j * 6.5, i * 4.4] });
  });

/** A pencil that sticks in the page. */
export const pencil = (assets: Assets, k: number): Model =>
  fold(assets, `pencil_${k}`, (c) => {
    const tall = 26 + (k % 3) * 4;
    const lean = pick([0.12, -0.08, 0.05], k);
    const at = (x: number, y: number, z: number): Point => [x + y * lean, y, z];
    const r = 1.35;
    // Three of its six sides are seen.
    for (let i = 0; i < 6; i++) {
      const [a, b] = [(i / 6) * TAU, ((i + 1) / 6) * TAU];
      const [p, q] = [[Math.sin(a) * r, Math.cos(a) * r], [Math.sin(b) * r, Math.cos(b) * r]] as const;
      c.facet([at(p[0], 0, p[1]), at(q[0], 0, q[1]), at(q[0], tall - 4, q[1]), at(p[0], tall - 4, p[1])], { tone: PALE, light: [0.72, 1, 0.86, 0.6, 0.6, 0.66][i] as number });
      c.facet([at(p[0], tall - 4, p[1]), at(q[0], tall - 4, q[1]), at(q[0] * 0.3, tall - 1.2, q[1] * 0.3), at(p[0] * 0.3, tall - 1.2, p[1] * 0.3)], { tone: '#ecc898', own: true, print: 'grain', ink: 0.4 });
      c.facet([at(p[0] * 0.3, tall - 1.2, p[1] * 0.3), at(q[0] * 0.3, tall - 1.2, q[1] * 0.3), at(0, tall, 0)], { tone: PALE, light: 0.7 });
    }
  });

/** One of the captain's soldiers with a little pair of scissors. */
export const cutterman = (assets: Assets, k: number): Model =>
  fold(assets, `cutterman_${k}`, (c) => {
    const s = 1.9;
    const y = 3.1;
    c.cut(moved(SOLDIER, 0, y, s), { tone: k % 2 ? '#3f63b4' : '#d8424c', print: 'plain', margin: 0.15 });
    for (const side of [-1, 1]) {
      c.cut(moved([[-0.42, -0.5], [-0.28, -0.5], [0.34, 0.42], [0.2, 0.42]], 0, y, side * s, s), { tone: '#f6ecd0', at: [0, 0, 0.26], thick: 0.06 });
      c.cut(circle(side * 0.42, y + 2.9, 0.34, 9), { tone: '#fff6d8', at: [0, 0, 0.28], thick: 0.06 });
      c.cut(circle(side * 0.36, y + 2.86, 0.16, 7), { tone: '#241a30', at: [0, 0, 0.36], thick: 0.04 });
      c.cut(box(side * 0.5 - 0.16, 0, side * 0.5 + 0.16, 1.4), { tone: '#2c2440', thick: 0.2 });
      // The scissors in his hands, half open.
      c.cut(moved(turned(cut([[-0.2, -1.2, 1], [0.2, -1.2, 1], [0.26, 0.4], [0.1, 2.7, 1], [-0.16, 0.4]]), side * 0.34), 3.3, y + 1.2), { tone: '#c8d2e6', at: [0, 0, 0.3 + side * 0.06], thick: 0.08, late: 0.4 });
      c.cut(moved(circle(0, 0, 0.62, 11), 3.3 + side * 0.62, y - 0.5), { tone: '#e8323c', holes: [moved(circle(0, 0, 0.34, 9), 3.3 + side * 0.62, y - 0.5)], at: [0, 0, 0.3 + side * 0.06], thick: 0.12, late: 0.4 });
    }
    c.tab(0, 3);
  });

/** Snippets that have been swept together. */
export const heap = (assets: Assets, k: number): Model =>
  fold(assets, `heap_${k}`, (c) => {
    const rng = new Random(`heap ${k}`);
    const colors = ['#ff7a5c', '#ffd24a', '#6cc8a4', '#8aa8f0', '#f4a0c8', '#f8f0dc', '#58b0b8'];
    for (let i = 0; i < (c.fine ? 46 : 18); i++) {
      const a = rng.range(0, TAU);
      const r = Math.sqrt(rng.next()) * 5;
      const h = 3.2 * (1 - r / 5) ** 1.3 * rng.range(0.6, 1.1) + 0.1;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r * 0.7];
      const [t, s] = [rng.range(0, TAU), rng.range(0.5, 1.15)];
      const slope = rng.range(-0.5, 0.5);
      const at = (u: number, v: number): Point => [x + (Math.cos(t) * u - Math.sin(t) * v) * s, h + u * slope * s, z + (Math.sin(t) * u + Math.cos(t) * v) * s];
      c.facet(i % 3 ? [at(-1, -0.6), at(1, -0.5), at(0.2, 1)] : [at(-0.8, -0.6), at(0.8, -0.7), at(1, 0.6), at(-0.7, 0.7)], { tone: rng.pick(colors), light: rng.range(0.85, 1.1) });
    }
  });

/** The line somebody wants to cut along, on the page: dashes, and now and then little scissors. 64 long. */
export const cutline = (assets: Assets, scissors: boolean): Model =>
  fold(assets, `cutline_${scissors ? 1 : 0}`, (c) => {
    const o = { tone: '#fbf2dc', own: true } as const;
    for (let i = scissors ? 1 : 0; i < 8; i++) c.lay(box(-0.32, i * 8, 0.32, i * 8 + 4.6), o);
    if (!scissors) return;
    for (const side of [-1, 1]) {
      c.lay(turned(cut([[-0.28, 0, 1], [0.3, 0, 1], [0.34, 3], [0, 5.6, 1], [-0.24, 3]]), side * 0.3), o);
      c.lay(moved(circle(0, 0, 1.15, 14), side * 1.15, -1.4), { ...o, holes: [moved(circle(0, 0, 0.62, 12), side * 1.15, -1.4)] });
    }
  });

/** A torn edge of cardboard in front of everything else, 46 wide. */
export const boardRow = (assets: Assets, k: number): Model =>
  fold(assets, `boardrow_${k}`, (c) => {
    const rng = new Random(`boardrow ${k}`);
    if (k % 3 === 2) {
      // Fringes, cut with scissors.
      c.cut(grass(0, 46, 2.6, 3.4, 1.7, rng), { tone: PALE, print: 'board', ink: 0.5, thick: 0.34, shade: [0.7, 1.08] });
    } else {
      const top = (x: number): number => 1.7 + 0.9 * fbm(x * 0.21 + k, k, 0, 2) + 0.4 * fbm(x * 0.9, k, 2, 1);
      c.cut(hill(0, 46, top, [], 1.6), { tone: PALE, print: 'board', ink: 0.55, board: true, shade: [0.72, 1.1] });
    }
    c.tab(10, 8, '#d8b888').tab(33, 7, '#d8b888');
  });

// ------------------------------------------------------------------------------- the garden

/** A low picket fence, 46 wide. */
export const pickets = (assets: Assets, k: number): Model =>
  fold(assets, `pickets_${k}`, (c) => {
    const o = { tone: PALE, print: 'grain', ink: 0.25, thick: 0.3 } as const;
    for (const y of [1, 2.5]) c.cut(box(0, y, 46, y + 0.42), { ...o, at: [0, 0, -0.25] });
    for (let i = 0; i < 24; i++) {
      const [x, h] = [0.6 + i * 1.92, 3.3 + (k === 1 ? 0.5 * Math.sin(i * 0.8) : 0)];
      c.cut([[x, 0], [x + 0.95, 0], [x + 0.95, h], [x + 0.48, h + 0.8], [x, h]], { ...o, margin: 0.08, late: (i % 6) * 0.12 });
    }
    c.tab(12, 8).tab(34, 8);
  });

/** A bed of vegetables, 14 wide: cabbages, carrots, or pumpkins of honeycomb paper with a light inside. */
export const bed = (assets: Assets, k: number): Model =>
  fold(assets, `bed_${k}`, (c) => {
    const rng = new Random(`bed ${k}`);
    c.lay(box(-7.6, -1.6, 7.6, 1.6), { tone: '#5a3a56', print: 'hatch', ink: 0.5, own: true, y: 0.08 });
    for (let i = 0; i < 5; i++) {
      const x = -6 + i * 3 + rng.range(-0.3, 0.3);
      if (k % 3 === 0) {
        for (const [j, [w, h, dx, tone]] of ([[3.2, 2.5, 0, '#6ab45c'], [2.3, 2.1, -0.4, '#94d070'], [1.5, 1.7, 0.2, '#c4ec94']] as const).entries()) c.cut(puff(w, h, 7, rng, 1.3), { tone, print: 'veins', ink: 0.4, at: [x + dx, 0, j * 0.35], margin: 0.1, late: 0.1 * i + j * 0.15 });
      } else if (k % 3 === 1) {
        c.cut(cut(both([[0.18, 0.1, 1], [0.62, 0.9], [0.6, 1.5], [0, 1.7]])), { tone: '#ff8a3c', print: 'hatch', ink: 0.4, at: [x, 0, 0.2], margin: 0.08 });
        for (const a of [-0.5, -0.17, 0.17, 0.5]) c.cut(turned(leaf(2.6, 0.7, 4), a), { tone: '#4aa868', at: [x, 1.5, a * 0.3], late: 0.3 });
      } else if (i % 2 === 0) {
        c.comb([[0.05, 0.2], [1.1, 0.35], [1.6, 0.95], [1.62, 1.5], [1.2, 2.2], [0.1, 2.35]], c.fine ? 16 : 10, { tone: '#ff9a3c', thin: 0.9, glow: 0.3, at: [x, 0, 0] });
        c.cut(cut([[-0.16, 2.2, 1], [0.16, 2.2, 1], [0.3, 2.9], [0.7, 3.2, 1], [0.5, 3.4, 1], [0, 3]]), { tone: '#4a8a54', at: [x, 0, 0.1] });
        c.cut(turned(leaf(2.2, 1.7), 1), { tone: '#58a860', print: 'veins', ink: 0.5, at: [x, 2.2, -0.2] });
      }
    }
  });

/** An apple tree, 24 high: a round crown with red apples in it. */
export const appleTree = (assets: Assets, k: number): Model =>
  fold(assets, `apple_${k}`, (c) => {
    const rng = new Random(`apple ${k}`);
    for (const [i, a] of [0, TAU / 4].entries()) c.cut(trunk(0.85, 13, rng), { tone: '#6a4470', own: true, print: 'grain', ink: 0.5, leaf: a, late: i * 0.3 });
    c.cut(puff(17, 14, 10, rng, 16), { tone: PALE, print: 'veins', ink: 0.45, margin: 0.26, knee: 11 });
    c.cut(puff(13, 10.5, 9, rng, 15), { tone: PALE, print: 'veins', ink: 0.45, margin: 0.24, at: [0.8, 0, 0.7], knee: 11, late: 0.4, shade: [0.9, 1.2] });
    c.cut(puff(16, 13, 9, rng, 16), { tone: '#a394b4', leaf: TAU / 4, late: 0.5, knee: 11 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + rng.range(-0.2, 0.2);
      const [x, y] = [Math.cos(a) * rng.range(2.5, 6), 15.6 + Math.sin(a) * rng.range(2, 4.6)];
      c.cut(circle(x, y, 0.72, 10), { tone: i % 3 ? '#ff5a4c' : '#ffc84c', own: true, at: [0, 0, 1], margin: 0.08, late: 0.7, knee: 11 });
    }
    c.tab(0, 4);
  });

/** A greenhouse of tissue paper with a lamp inside. */
export const greenhouse = (assets: Assets): Model =>
  fold(assets, 'greenhouse', (c) => {
    const [w, h, ridge, deep] = [9, 8, 12.5, 7];
    const pane = { tone: '#8ad4b0', own: true, thin: 0.8, glow: 0.24, print: 'squares', ink: 0.3, size: 1.3 } as const;
    c.cut([[-w, 0], [w, 0], [w, h], [0, ridge], [-w, h]], { ...pane, holes: [box(-1.6, 0.4, 1.6, 6)] });
    c.cut([[-w, 0], [w, 0], [w, h], [0, ridge], [-w, h]], { ...pane, at: [0, 0, -deep * 2] });
    for (const side of [-1, 1]) {
      c.facet([[side * w, 0, 0], [side * w, 0, -deep * 2], [side * w, h, -deep * 2], [side * w, h, 0]], pane);
      c.facet([[side * w, h, 0], [side * w, h, -deep * 2], [0, ridge, -deep * 2], [0, ridge, 0]], { ...pane, light: 1.1 });
    }
    // Its frame is white card.
    const bar = { tone: '#fff8e8', own: true, at: [0, 0, 0.2] as Point, thick: 0.3 };
    for (const x of [-w, -4.5, 4.5, w]) c.cut(box(x - 0.28, 0, x + 0.28, h + (1 - Math.abs(x) / w) * (ridge - h)), bar);
    for (const y of [4, h]) c.cut(box(-w, y - 0.2, w, y + 0.2), bar);
    for (const side of [-1, 1]) c.cut([[side * (w + 0.7), h - 0.6], [side * (w + 0.7), h + 0.1], [0, ridge + 0.6], [0, ridge - 0.2]], bar);
    // Something large has grown in there.
    for (const [x, s] of [[-3.4, 5], [3.2, 6], [0, 4]] as const) for (const a of [-0.7, 0, 0.7]) c.cut(turned(leaf(s, s * 0.36), a), { tone: '#3a8a64', own: true, at: [x, 0.3, -4 - Math.abs(x)] });
    c.tab(-5, 5).tab(5, 5);
  });

/** A beehive of honeycomb paper, and three bees on wires. */
export const hive = (assets: Assets): Model =>
  fold(assets, 'hive', (c) => {
    c.comb([[2.4, 1], [2.7, 1.8], [2.4, 2.4], [2.6, 3], [2.1, 3.7], [2.2, 4.3], [1.5, 5], [1.4, 5.6], [0.1, 6.2]], c.fine ? 20 : 12, { tone: '#ffc84c', thin: 0.8, glow: 0.25 });
    c.cut(circle(0, 1.9, 0.6, 10), { tone: '#4a2c40', own: true, at: [0, 0, 2.7], thick: 0.1 });
    c.cut(box(-2.9, 0, 2.9, 0.9), { tone: '#a87850', own: true, print: 'grain', ink: 0.6, thick: 1.2 });
    for (const [x, y] of [[-3.4, 6], [3, 8], [4.4, 4.6]] as const) {
      c.thread([x * 0.3, 1, 0.6], [x, y, 1], 0.03);
      c.cut(moved(circle(0, 0, 0.62, 10, 0.72), x, y), { tone: '#ffd24c', own: true, print: 'stripes', ink: 0.9, size: 0.12, at: [0, 0, 1.1], thick: 0.16 });
      for (const a of [-0.4, 0.4]) c.cut(moved(turned(leaf(0.95, 0.5), a), x, y + 0.3), { tone: '#f4fbff', own: true, thin: 1, glow: 0.2, at: [0, 0, 1], thick: 0.05 });
    }
  });

/** The slit in which a figure slides, and the tab one pulls, with its arrow. `far`: how far to each side, `side`: where the tab comes out. */
export const slit = (assets: Assets, far: number, side: 1 | -1): Model =>
  fold(assets, `slit_${far}_${side}`, (c) => {
    c.lay(box(-far - 1.4, -0.22, far + 1.4, 0.22), { tone: '#140c22', own: true });
    const [a, b] = [side * 13, side * 24];
    c.lay(box(Math.min(a, b), -1.9, Math.max(a, b), 1.9), { tone: '#fbf2dc', own: true, y: 0.16 });
    c.lay(box(a - 0.16, -2.2, a + 0.16, 2.2), { tone: '#140c22', own: true, y: 0.18 });
    c.lay(moved(turned(ARROW, -Math.PI / 2), side * 18.4, 0, side * 1.15, 1.15), { tone: '#e8503c', own: true, y: 0.2 });
    c.lay(circle(side * 23, 0, 0.62, 10), { tone: '#140c22', own: true, y: 0.2 });
  });

// ----------------------------------------------------------------------------- the blueprint

/** Notes on a plan: a measured line with its arrows, circles of a pair of compasses. 20 wide. */
export const marks = (assets: Assets, k: number): Model =>
  fold(assets, `marks_${k}`, (c) => {
    const o = { tone: '#e8f2ff', own: true } as const;
    if (k % 2) {
      c.lay(box(-9, -0.14, 9, 0.14), o);
      for (const side of [-1, 1]) {
        c.lay([[side * 10, 0], [side * 8.4, 0.8], [side * 8.4, -0.8]], o);
        c.lay(box(side * 10 - 0.12, -2, side * 10 + 0.12, 2), o);
      }
    } else for (const r of [3, 5.4, 8]) for (let i = 0; i < 14; i++) if (r !== 5.4 || i % 2) {
      const [p, q] = [(i / 14) * TAU, ((i + 0.62) / 14) * TAU];
      const ring = (radius: number, from: number, to: number): [number, number][] => Array.from({ length: 5 }, (_, j) => { const a = from + ((to - from) * j) / 4; return [Math.cos(a) * radius, Math.sin(a) * radius]; });
      c.lay([...ring(r + 0.13, p, q), ...ring(r - 0.13, q, p)], o);
    }
  });

/** A pair of compasses as high as a tower, or a set square. */
export const instrument = (assets: Assets, k: number): Model =>
  fold(assets, `instrument_${k}`, (c) => {
    const o = { tone: '#dce8ff', own: true, print: 'plain' as Print, margin: 0.14, edge: '#ffffff', thick: 0.5 };
    if (k % 2) {
      c.cut([[-11, 0], [11, 0], [-11, 20]], { ...o, tone: '#6a9ae0', thin: 0.6, holes: [[[-8, 3], [3.6, 3], [-8, 13.6]]] });
      for (let i = 0; i < 18; i++) c.cut(box(-10 + i * 1.15, 0.3, -9.9 + i * 1.15, i % 5 ? 1 : 1.7), { tone: '#ffffff', own: true, at: [0, 0, 0.32], thick: 0.04 });
    } else {
      for (const side of [-1, 1]) c.cut([[side * 6.6, 0], [side * 6.1, 1.6], [side * 0.5, 22], [side * 0.5 - side * 1.1, 22], [side * 5.2, 1.8]], { ...o, tone: '#8ab4f0' });
      c.cut(circle(0, 22.4, 1.7, 14), { ...o, at: [0, 0, 0.4] });
      c.cut(box(-0.5, 23.6, 0.5, 26.4), o);
      c.cut(star(0.8, 6, 0.7, 0, 22.4), { tone: '#24539c', own: true, at: [0, 0, 0.7], thick: 0.06 });
    }
  });
