import * as THREE from 'three';

import { fbm } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import type { Mesher, Point, Tone } from '../mesher';
import { tones } from '../mesher';
import { BACK, BOOKS, COVER, RULER } from './ink-print';
import { type Bench, circle, forge } from './town-kit';

/**
 * Small things from a desk at the scale of a bat: boats folded from newspaper, pencils, rulers, books, slates,
 * droppers and paper trees. One unit is about four millimetres. Paper is `cloth` or `petal` and carries a print (see
 * ink-print.ts), so its texture coordinates are places in a picture; everything else is painted by its corners.
 */

const TAU = Math.PI * 2;
export const WHITE = new THREE.Color('#ffffff');
export const BRASS = tones('#c98f3a', '#f0c264', '#8a5a26', '#ffe6a8');
const STEEL = tones('#aab4d0', '#dfe6f6', '#7c86a4');
const MATCH = tones('#ecd0a0', '#d8483c');
const FLAME = new THREE.Color('#ffc46a');
/** The inks of this country: crimson, emerald, gold, blue, violet, orange, turquoise and rose. */
export const INKS = tones('#ff5468', '#38cf86', '#ffbe48', '#5488ff', '#b070ff', '#ff8648', '#48cfe0', '#ff86c0');
/** Lacquer of pencils. */
export const LACQUER = tones('#e04a3a', '#f0b030', '#3fae6c', '#e8dcc4', '#e87838');
const PLAIN = tones('#efe2c4', '#fffaf0', '#cbbfae');

type Place = readonly [u: number, v: number];

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const n = new THREE.Vector3();

/** A flat piece of paper: its corners counter-clockwise as seen from the front, each with its place in the print. */
export function piece(m: Mesher, p: readonly Point[], uv: readonly Place[], tone: Tone = WHITE, light: number | readonly number[] = 1): void {
  const [o, q, r] = p as readonly [Point, Point, Point];
  n.crossVectors(a.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]), b.set(r[0] - o[0], r[1] - o[1], r[2] - o[2])).normalize();
  const first = m.size;
  p.forEach(([x, y, z], i) => {
    const [u, v] = uv[i] as Place;
    m.vertex(x, y, z, n.x, n.y, n.z, u, v, tone, typeof light === 'number' ? light : light[i]);
  });
  for (let i = 1; i + 1 < p.length; i++) m.triangle(first, first + i, first + i + 1);
}

/** Bent paper: `at` gives the place for (0..1, 0..1), counted from the left and from the top. */
export function bent(m: Mesher, columns: number, rows: number, at: (u: number, v: number) => Point, uv: (u: number, v: number) => Place = (u, v) => [u, v], tone: Tone = WHITE, light: (u: number, v: number) => number = () => 1): void {
  const first = m.size;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const [u, v] = [i / columns, j / rows];
      const e = 0.01;
      const [p, q, r, s] = [at(Math.max(0, u - e), v), at(Math.min(1, u + e), v), at(u, Math.max(0, v - e)), at(u, Math.min(1, v + e))];
      n.crossVectors(a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]), b.set(r[0] - s[0], r[1] - s[1], r[2] - s[2])).normalize();
      m.vertex(...at(u, v), n.x, n.y, n.z, ...uv(u, v), tone, light(u, v));
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const k = first + j * (columns + 1) + i;
      m.triangle(k, k + columns + 1, k + 1);
      m.triangle(k + 1, k + columns + 1, k + columns + 2);
    }
  }
}

/** A turned thing that carries a picture around it `times` times. `outline`: [radius, height] from the top down. */
export function wrapped(m: Mesher, outline: readonly Place[], sides: number, times = 1, tone: Tone = WHITE): void {
  const top = (outline[0] as Place)[1];
  const tall = top - (outline[outline.length - 1] as Place)[1];
  const first = m.size;
  outline.forEach(([r, y], j) => {
    const [before, after] = [outline[Math.max(0, j - 1)] as Place, outline[Math.min(outline.length - 1, j + 1)] as Place];
    const [dr, dy] = [after[0] - before[0], after[1] - before[1]];
    const l = Math.hypot(dr, dy) || 1;
    for (let k = 0; k <= sides; k++) {
      const [c, s] = [Math.sin((k / sides) * TAU), Math.cos((k / sides) * TAU)];
      m.vertex(c * r, y, s * r, (c * -dy) / l, dr / l, (s * -dy) / l, (k / sides) * times, (top - y) / tall, tone, 0.86 + 0.14 * c);
    }
  });
  for (let j = 0; j + 1 < outline.length; j++) {
    for (let k = 0; k < sides; k++) {
      const q = first + j * (sides + 1) + k;
      m.triangle(q, q + sides + 1, q + 1);
      m.triangle(q + 1, q + sides + 1, q + sides + 2);
    }
  }
}

/** A small lantern: brass above and below, light in between. */
export function lantern(bench: Bench, x: number, y: number, z: number, size: number): void {
  const [gold, glow] = [bench('gold'), bench('glow')];
  gold.lathe([x, y, z], [0, 1, 0], [[-0.6, 0.02], [-0.56, 0.3], [-0.44, 0.32], [-0.42, 0.2]].map(([h, r]) => [(h as number) * size, (r as number) * size]), 8, BRASS[0] as Tone);
  gold.lathe([x, y, z], [0, 1, 0], [[0.34, 0.34], [0.42, 0.34], [0.62, 0.12], [0.8, 0.08], [0.82, 0.01]].map(([h, r]) => [(h as number) * size, (r as number) * size]), 8, BRASS[1] as Tone);
  glow.lathe([x, y, z], [0, 1, 0], [[-0.44, 0.12], [-0.2, 0.28], [0.12, 0.29], [0.36, 0.16]].map(([h, r]) => [(h as number) * size, (r as number) * size]), 8, FLAME);
}

/** A match: its red head is at `q`. */
export function match(m: Mesher, p: Point, q: Point, thick = 0.3): void {
  m.beam(p, q, thick, thick, MATCH[0] as Tone, 0.05);
  m.ball(q[0], q[1], q[2], thick * 0.82, MATCH[1] as Tone, 8, 6);
}

// ------------------------------------------------------------------------------------ boats

/** Half the length of a boat, how deep it goes, half its width, and the fold that stands up in its middle. The middle of the ball that hits is the origin. */
const HULL = { long: 4.35, keel: 1.95, deep: 5.3, beam: 2.7, rail: -0.75, fold: 3.4, peak: 3.8 };

/**
 * A boat folded from the newspaper. `side`: one sees it from the side as it crosses the way; `sail`: it comes along
 * with its bow in front and has set a sheet of squared paper; `hull`: nothing but the boat, bow in front.
 */
export function boat(bench: Bench, kind: 'side' | 'sail' | 'hull'): void {
  const { long, keel, deep, beam, rail, fold, peak } = HULL;
  const [paper, squared, wood] = [bench('cloth'), bench('petal'), bench('skin')];
  const turn = (x: number, y: number, z: number): Point => (kind === 'side' ? [x, y, z] : [z, y, -x]);
  // The name of the newspaper stands right below the rail, and there is room for the whole of it, with its accents.
  const print = (x: number, y: number): Place => [0.5 + x * 0.132, (rail - y) * 0.132 - 0.016];
  for (const side of [-1, 1]) {
    const at = (x: number, y: number, z: number): Point => turn(x, y, z * side);
    const outer = (p: readonly (readonly [number, number, number])[], light: readonly number[]): void => {
      const list = p.map((q, i) => ({ q, l: light[i] as number }));
      if (side < 0) list.reverse();
      piece(paper, list.map(({ q }) => at(...q)), list.map(({ q }) => print(q[0] * side, q[1])), WHITE, list.map(({ l }) => l));
    };
    outer([[-keel, -deep, 0.5], [keel, -deep, 0.5], [2, rail, beam], [-2, rail, beam]], [0.62, 0.62, 1.02, 1.02]);
    outer([[keel, -deep, 0.5], [long, 0.7, 0], [2, rail, beam]], [0.6, 1, 0.94]);
    outer([[-long, 0.7, 0], [-keel, -deep, 0.5], [-2, rail, beam]], [1, 0.6, 0.94]);
    // The bright edge of the paper, and what one sees inside.
    paper.tube([at(-long, 0.7, 0), at(-2, rail, beam), at(2, rail, beam), at(long, 0.7, 0)], 0.07, 4, PLAIN[1] as Tone, { caps: false });
    piece(paper, [at(-2, rail, beam), at(2, rail, beam), at(2.6, rail - 0.9, 0.2), at(-2.6, rail - 0.9, 0.2)], [[0.1, 0.96], [0.5, 0.96], [0.5, 0.8], [0.1, 0.8]], PLAIN[2], 0.8);
    // The fold in the middle.
    piece(paper, [at(-fold, rail - 0.2, 0.34), at(fold, rail - 0.2, 0.34), at(0, peak, 0.02)], [[0.2, 0.98], [0.8, 0.98], [0.5, 0.56]], WHITE, [0.72, 0.72, 1.08]);
  }
  paper.tube([turn(-fold, rail, 0), turn(0, peak + 0.05, 0), turn(fold, rail, 0)], 0.07, 4, PLAIN[1] as Tone, { caps: false });
  if (kind === 'hull') return;
  match(wood, turn(0, kind === 'side' ? 3 : -0.6, 0), turn(0, 6.1, 0));
  if (kind === 'side') {
    wood.beam(turn(-0.2, 5.3, 0), turn(1.7, 5.3, 0), 0.2, 0.2, MATCH[0] as Tone, 0.03);
    lantern(bench, 1.5, 4.55, 0, 0.85);
    return;
  }
  wood.beam([-2.8, 3.5, 0.3], [2.8, 3.5, 0.3], 0.24, 0.24, MATCH[0] as Tone, 0.04);
  bent(squared, 6, 5, (u, v) => [(u - 0.5) * 5.2 * (1 - 0.12 * v), 3.5 - 3.6 * v, 0.3 + 0.95 * Math.sin(Math.PI * v) * (1 - (2 * u - 1) ** 2 * 0.5)], (u, v) => [u, v * 0.72], WHITE, (u, v) => 0.86 + 0.2 * Math.sin(Math.PI * v) - 0.14 * Math.abs(u - 0.5));
  lantern(bench, 0, 4.6, 0.5, 0.95);
}

// ---------------------------------------------------------------------------------- pencils

/** A pencil that stands upright from `low` to `high`; with its tip up, or its rubber. */
export function pencil(bench: Bench, low: number, high: number, r: number, tone: Tone, rubber: boolean, x = 0, z = 0): void {
  const [skin, gold] = [bench('skin'), bench('gold')];
  const cone = r * 3.6;
  const top = rubber ? high - r * 2.5 : high - cone;
  const arch = rubber ? 0 : 0.134 * cone;
  const dark = tone.clone().multiplyScalar(0.8);
  for (let k = 0; k < 6; k++) {
    const [p, q] = [(k / 6) * TAU, ((k + 1) / 6) * TAU];
    const middle = (p + q) / 2;
    const [nx, nz] = [Math.cos(middle), Math.sin(middle)];
    const columns = rubber ? 1 : 5;
    const first = skin.size;
    for (let i = 0; i <= columns; i++) {
      const t = i / columns;
      const [cx, cz] = [x + r * (Math.cos(q) * (1 - t) + Math.cos(p) * t), z + r * (Math.sin(q) * (1 - t) + Math.sin(p) * t)];
      const light = 0.78 + 0.28 * Math.max(0, nz) + 0.08 * nx;
      skin.vertex(cx, low, cz, nx, 0, nz, 0, 0, tone, light * 0.8);
      skin.vertex(cx, top + arch * Math.sin(Math.PI * t), cz, nx, 0, nz, 0, 0, tone, light);
    }
    for (let i = 0; i < columns; i++) {
      const c = first + i * 2;
      skin.triangle(c, c + 2, c + 1);
      skin.triangle(c + 1, c + 2, c + 3);
    }
  }
  // A golden ring and a dark one, as good pencils have them.
  for (const [d, t] of [[r * 1.6, null], [r * 2.2, dark]] as const) (t ? skin : gold).lathe([x, top - d, z], [0, 1, 0], [[0, r * 1.02], [r * 0.22, r * 1.02]], 12, t ?? (BRASS[1] as Tone));
  if (rubber) {
    gold.lathe([x, top, z], [0, 1, 0], [[-0.1, r * 1.0], [0, r * 1.06], [r * 0.3, r * 1.0], [r * 0.45, r * 1.07], [r * 0.6, r * 1.0], [r * 0.9, r * 1.06], [r * 1.05, r * 0.98]], 16, (_t, i) => BRASS[i % 2 ? 1 : 0] as Tone);
    skin.lathe([x, top + r * 1.0, z], [0, 1, 0], [[0, r * 0.95], [r * 0.9, r * 0.96], [r * 1.35, r * 0.78], [r * 1.5, r * 0.3], [r * 1.52, 0.001]], 16, RUBBER);
    return;
  }
  skin.lathe([x, top, z], [0, 1, 0], [[0, r * 0.99], [cone * 0.72, r * 0.28], [cone * 0.73, r * 0.27], [cone, 0.02]], 14, (_t, i) => (i < 2 ? CUT : LEAD));
}
const RUBBER = new THREE.Color('#f09aa0');
const CUT = new THREE.Color('#ecc58c');
const LEAD = new THREE.Color('#4a4866');

/** A pencil that lies in the direction of X, its tip at the right end. */
export function lying(bench: Bench, from: number, to: number, y: number, z: number, r: number, tone: Tone): void {
  const [skin, gold] = [bench('skin'), bench('gold')];
  const cone = r * 3.6;
  const end = to - cone;
  for (let k = 0; k < 6; k++) {
    const [p, q] = [((k + 0.5) / 6) * TAU, ((k + 1.5) / 6) * TAU];
    skin.quad([[from, y + Math.cos(q) * r, z + Math.sin(q) * r], [from, y + Math.cos(p) * r, z + Math.sin(p) * r], [end, y + Math.cos(p) * r, z + Math.sin(p) * r], [end, y + Math.cos(q) * r, z + Math.sin(q) * r]], tone, 0.78 + 0.3 * Math.max(0, Math.cos((p + q) / 2)));
  }
  gold.lathe([end - r * 2, y, z], [1, 0, 0], [[0, r * 1.02], [r * 0.3, r * 1.02]], 12, BRASS[1] as Tone);
  skin.lathe([end, y, z], [1, 0, 0], [[0, r * 0.97], [cone * 0.72, r * 0.28], [cone * 0.73, r * 0.27], [cone, 0.02]], 14, (_t, i) => (i < 2 ? CUT : LEAD));
  skin.lathe([from, y, z], [1, 0, 0], [[0, 0.001], [0.02, r * 0.95]], 6, CUT);
}

// ----------------------------------------------------------------------------- rulers, cranes

/** A ruler from (x0) to (x1) that shows its scale to the player. `up`: it stands upright from x0 to x1 instead. */
export function ruler(m: Mesher, x0: number, x1: number, middle: number, front: number, wide: number = RULER.wide, up = false): void {
  const [h, deep] = [wide / 2, 0.42];
  const at = (u: number, v: number, z: number): Point => (up ? [middle - v, u, z] : [u, middle + v, z]);
  const k = RULER.wide / wide;
  const face = (z: number, back: boolean): void => {
    const p = [[x0, -h], [x1, -h], [x1, h], [x0, h]] as const;
    const list = back ? [...p].reverse() : p;
    // Whoever looks at its back sees another scale, not the same one mirrored.
    piece(m, list.map(([u, v]) => at(u, v, z)), list.map(([u, v]): Place => [(back ? x1 - u : u - x0) * k, (h - v) * k]), WHITE, back ? 0.7 : [0.88, 0.88, 1.08, 1.08]);
  };
  face(front, false);
  face(front - deep, true);
  for (const [v, light] of [[h, 1.2], [-h, 0.55]] as const) {
    const p = [at(x0, v, front), at(x1, v, front), at(x1, v, front - deep), at(x0, v, front - deep)];
    if (v < 0) p.reverse();
    piece(m, p, p.map((_q, i) => [i * 0.2, 0.1]), WHITE, light);
  }
  for (const [u, s] of [[x0, -1], [x1, 1]] as const) {
    const p = [at(u, -h, front), at(u, h, front), at(u, h, front - deep), at(u, -h, front - deep)];
    if (s > 0) p.reverse();
    piece(m, p, p.map((_q, i) => [i * 0.2, 0.1]), WHITE, 0.8);
  }
}

/** A paper clip that hangs down from (x, y). */
function clip(m: Mesher, x: number, y: number, long: number, side: boolean): void {
  const w = long * 0.2;
  const line = [[-1, -0.34], [-1, -0.86], [-0.55, -1], [0.55, -1], [1, -0.86], [1, -0.13], [0.6, 0], [-0.3, 0], [-0.62, -0.13], [-0.62, -0.7], [0, -0.82], [0.6, -0.7], [0.6, -0.3]] as const;
  m.tube(line.map(([u, v], i): Point => (side ? [x + 0.05 * (i % 2), y + v * long, u * w] : [x + u * w, y + v * long, 0.05 * (i % 2)])), long * 0.055, 5, STEEL[side ? 0 : 1] as Tone);
}

/** A chain of paper clips from `top` down to `bottom`. */
export function clips(m: Mesher, top: number, bottom: number, x = 0): void {
  const count = Math.max(1, Math.round((top - bottom) / 2));
  const step = (top - bottom) / count;
  for (let i = 0; i < count; i++) clip(m, x, top - i * step + step * 0.09, step * 1.18, i % 2 === 1);
}

/** What a boat hangs on: two threads from its ends to a hook, and a chain up to the axle at `axle`. */
export function tackle(bench: Bench, bow: number, rail: number, hook: number, axle: number): void {
  const thread = bench('skin');
  for (const side of [-1, 1]) for (const x of [-0.5, 0.5]) thread.beam([x * 1.6, rail, side * bow], [0, hook, 0], 0.11, 0.11, THREAD, 0.01);
  const metal = bench('metal');
  metal.tube(Array.from({ length: 9 }, (_, i): Point => [Math.sin((i / 8) * 4.4 - 0.6) * 0.5, hook + 0.42 - Math.cos((i / 8) * 4.4 - 0.6) * 0.5, 0]), 0.11, 6, STEEL[1] as Tone);
  clips(metal, axle, hook + 0.7);
}
const THREAD = new THREE.Color('#e8564c');

/** A crane made of rulers. It stands at the origin, its foot at y = 0, and reaches to x = `reach` at the height `high`. */
export const crane = (assets: Assets, high: number, reach: number): string =>
  forge(assets, `ink_crane_${high}_${reach}`, (bench) => {
    const [cloth, skin, gold] = [bench('cloth'), bench('skin'), bench('gold')];
    const side = Math.sign(reach);
    for (const x of [-1.9, 1.9]) ruler(cloth, 0, high + 7, x, 0.6, 1.5, true);
    ruler(cloth, Math.min(-side * 9, reach), Math.max(-side * 9, reach), high + 0.9, 1.15, 2.5);
    // Matches brace the tower.
    for (let y = 2; y + 5 < high; y += 5.6) {
      match(skin, [-1.9, y, 0.85], [1.9, y + 5, 0.85], 0.32);
      match(skin, [1.9, y, 0.1], [-1.9, y + 5, 0.1], 0.32);
    }
    for (const x of [-1.9, 1.9]) for (const y of [0.8, high + 0.9]) gold.ball(x, y, 1.4, [0.5, 0.5, 0.25], BRASS[1] as Tone, 10, 6);
    // Red thread holds the arm, a rubber is the counterweight.
    skin.beam([0, high + 6.8, 0.7], [reach * 0.82, high + 2.1, 0.9], 0.16, 0.16, THREAD, 0.01);
    skin.beam([0, high + 6.8, 0.7], [-side * 7.6, high + 2.1, 0.9], 0.16, 0.16, THREAD, 0.01);
    rubber(bench, -side * 7.4, high - 2.4, 0.9, 4.4, 3.2, 3.4);
    gold.lathe([reach - side * 0.7, high + 0.4, -0.4], [0, 0, 1], [[0, 0.1], [0, 0.95], [0.3, 0.8], [0.6, 0.95], [0.6, 0.1]], 16, BRASS[0] as Tone);
    lantern(bench, 0, high + 8.4, 0.6, 1.8);
    skin.beam([-2.6, high + 7, 0.6], [2.6, high + 7, 0.6], 0.4, 0.8, MATCH[0] as Tone, 0.05);
    for (const x of [-3.4, 3.4]) skin.beam([x, 0, 0.6], [x * 0.55, 4.6, 0.6], 0.6, 0.6, MATCH[0] as Tone, 0.08);
  });

/** A rubber, half red and half blue, a little worn. Its foot stands at `y`. */
export function rubber(bench: Bench, x: number, y: number, z: number, wide: number, tall: number, deep: number): void {
  const m = bench('skin');
  const [red, blue] = tones('#e87a6c', '#5a7ec8') as [Tone, Tone];
  m.board(x - wide / 2, x + wide * 0.18, [y, y], [y + tall, y + tall], z + deep / 2, deep, red, 0.35);
  m.board(x + wide * 0.18, x + wide / 2, [y, y], [y + tall, y + tall * 0.94], z + deep / 2, deep, blue, 0.35);
}

// ------------------------------------------------------------------------------------ books

interface Tome {
  x: number;
  /** Its lower side. */
  y: number;
  z: number;
  /** Length of its back, thickness, and how far it reaches from the back to the edge of its leaves. */
  wide: number;
  tall: number;
  deep: number;
  title: number;
  turn?: number;
}

/** A book that lies there and shows its back (`cloth`: the backs, `petal`: the leaves). */
export function tome(bench: Bench, { x, y, z, wide, tall, deep, title, turn = 0 }: Tome): void {
  const [leather, leaves] = [bench('cloth'), bench('petal')];
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = (u: number, h: number, d: number): Point => [x + u * c + d * s, y + h, z - u * s + d * c];
  const [w, front, back] = [wide / 2, deep / 2, -deep / 2];
  const row = title % BOOKS;
  const plain: Place = [BACK.plain, (row + 0.5) / BOOKS];
  // The back is round, and the covers end in it.
  const lip = Math.min(0.5, tall * 0.09);
  const bulge = Math.min(1.1, tall * 0.2);
  const spine = (x0: number, x1: number, u0: number, u1: number): void =>
    bent(leather, 1, 6, (u, v) => at(x0 + (x1 - x0) * u, tall * (1 - v), front + bulge * Math.sin(Math.PI * v) ** 0.7), (u, v) => [u0 + (u1 - u0) * u, (row + 0.02 + 0.96 * v) / BOOKS], WHITE, (_u, v) => 1.12 - 0.45 * v);
  // Long books have bare leather at both ends, so that the title keeps its proportions.
  const half = Math.min(w, (tall * BACK.long) / 2);
  spine(-half, half, 0, 1);
  if (w > half + 0.1) {
    spine(-w, -half, BACK.plain, BACK.plain);
    spine(half, w, BACK.plain, BACK.plain);
  }
  for (const [low, high, bright] of [[tall - lip, tall, 1.05], [0, lip, 0.6]] as const) {
    const flat = (h: number, up: boolean, light: number): void => {
      const p = [at(-w, h, front), at(w, h, front), at(w, h, back - 0.4), at(-w, h, back - 0.4)];
      if (!up) p.reverse();
      piece(leather, p, p.map(() => plain), WHITE, light);
    };
    flat(high, true, bright);
    flat(low, false, bright * 0.55);
    for (const side of [-1, 1]) {
      const p = [at(side * w, low, front), at(side * w, low, back - 0.4), at(side * w, high, back - 0.4), at(side * w, high, front)];
      if (side < 0) p.reverse();
      piece(leather, p, p.map(() => plain), WHITE, bright * 0.9);
    }
    piece(leather, [at(w, low, back - 0.4), at(-w, low, back - 0.4), at(-w, high, back - 0.4), at(w, high, back - 0.4)], [plain, plain, plain, plain], WHITE, bright * 0.8);
  }
  const [l, h] = [lip, tall - lip];
  for (const side of [-1, 1]) {
    const p = [at(side * (w - 0.35), l, front), at(side * (w - 0.35), l, back), at(side * (w - 0.35), h, back), at(side * (w - 0.35), h, front)];
    const uv: Place[] = [[0, h - l], [deep, h - l], [deep, 0], [0, 0]];
    if (side < 0) {
      p.reverse();
      uv.reverse();
    }
    piece(leaves, p, uv, PLAIN[1], [0.72, 0.72, 0.98, 0.98]);
  }
  piece(leaves, [at(w - 0.35, l, back), at(-w + 0.35, l, back), at(-w + 0.35, h, back), at(w - 0.35, h, back)], [[0, h - l], [wide, h - l], [wide, 0], [0, 0]], PLAIN[1], [0.66, 0.66, 0.92, 0.92]);
}

/** A pile of books, its foot at y = 0. Returns its name and its height. */
export function pile(assets: Assets, seed: number, count: number, wide: number, deep: number): { name: string; tall: number } {
  const rng = new Random(`pile ${seed}`);
  const list: Tome[] = [];
  let y = 0;
  for (let i = 0; i < count; i++) {
    const tall = rng.range(2.6, 5.4);
    list.push({ x: rng.range(-1.6, 1.6), y, z: rng.range(-1.2, 1.2), wide: wide * rng.range(0.78, 1.08), tall, deep: deep * rng.range(0.8, 1.05), title: rng.int(0, BOOKS - 1), turn: rng.range(-0.16, 0.16) });
    y += tall;
  }
  return { name: forge(assets, `ink_pile_${seed}`, (bench) => list.forEach((t) => tome(bench, t))), tall: y };
}

/** One huge book that lies across the river like a bridge. */
export const span = (assets: Assets, title: number, wide: number): string => forge(assets, `ink_span_${title}_${wide}`, (bench) => tome(bench, { x: 0, y: 0, z: 0, wide, tall: 5.6, deep: 15, title }));

/** An open book that lies on its face like a roof, 1 unit wide on each side of the ridge (scale it). */
export function gable(bench: Bench, wide: number, high: number, deep: number, title: number, y: number, x = 0): void {
  const [leather, leaves] = [bench('cloth'), bench('petal')];
  const plain: Place = [BACK.plain, ((title % BOOKS) + 0.5) / BOOKS];
  for (const side of [-1, 1]) {
    const roof = (off: number, z0: number, z1: number, grow: number): Point[] => {
      const list: Point[] = [[x, y + high + off, z1], [x, y + high + off, z0], [x + side * wide * grow, y + off, z0], [x + side * wide * grow, y + off, z1]];
      return side > 0 ? list.reverse() : list;
    };
    piece(leather, roof(0.5, -deep / 2, deep / 2, 1.06), [plain, plain, plain, plain], WHITE, 1.06);
    piece(leather, [...roof(0.12, -deep / 2, deep / 2, 1.06)].reverse(), [plain, plain, plain, plain], WHITE, 0.5);
    const rim = (z: number, back: boolean): void => {
      const list: Point[] = [[x, y + high + 0.12, z], [x + side * wide * 1.06, y + 0.12, z], [x + side * wide * 1.06, y + 0.5, z], [x, y + high + 0.5, z]];
      piece(leather, side > 0 !== back ? list : list.reverse(), [plain, plain, plain, plain], WHITE, 1.25);
    };
    rim(deep / 2, false);
    rim(-deep / 2, true);
    // The leaves hang below the cover, thicker towards the back of the book.
    const front: Point[] = [[x, y + high - 1.0, deep / 2 - 0.35], [x + side * wide * 0.96, y - 0.42, deep / 2 - 0.35], [x + side * wide * 0.96, y + 0.12, deep / 2 - 0.35], [x, y + high + 0.12, deep / 2 - 0.35]];
    const uv: Place[] = [[0, 1.4], [wide, 1.4], [wide, 0.4], [0, 0]];
    if (side < 0) {
      front.reverse();
      uv.reverse();
    }
    piece(leaves, front, uv, PLAIN[1], 1);
  }
  bench('gold').beam([x, y + high + 0.62, -deep / 2 - 0.1], [x, y + high + 0.62, deep / 2 + 0.1], 0.36, 0.3, BRASS[1] as Tone, 0.06);
}

/** Open books, set up like tents: the mountains of this country. 2 x 1 x 1, foot at y = 0. They wear the prints of `covers`. */
export const mountain = (assets: Assets, title: number): string =>
  forge(assets, `ink_mountain_${title}`, (bench) => {
    const [leather, leaves] = [bench('cloth'), bench('petal')];
    const at = (u: number, v: number): Place => [((title % COVER.columns) + 0.01 + 0.98 * u) / COVER.columns, (Math.floor(title / COVER.columns) + 0.01 + 0.98 * v) / COVER.rows];
    for (const side of [-1, 1]) {
      // The covers are bent a little, as if the book had been read often.
      const [front, back] = side > 0 ? [-0.5, 0.5] : [0.5, -0.5];
      bent(leather, 5, 1, (u, v) => [side * u * 1.04, 1.03 * (1 - u) + 0.07 * Math.sin(Math.PI * u), front + (back - front) * v], (u, v) => at(u, v), WHITE, (u) => 0.7 + 0.4 * u);
      for (const z of [0.44, -0.44]) {
        const out = (side > 0) === (z > 0);
        for (let k = 0; k < 6; k++) {
          const [p, q] = [side * (0.95 - k * 0.15), side * (0.95 - (k + 1) * 0.15)];
          const fan: Point[] = [[side * 0.01, 0.97, z], [p, 0, z + (k % 2 ? 0.02 : -0.01) * Math.sign(z)], [q, 0, z]];
          piece(leaves, out ? fan : fan.reverse(), [[0, 0], [k * 3, 8], [k * 3 + 3, 8]], PLAIN[1], [0.62, k % 2 ? 1 : 0.8, k % 2 ? 0.86 : 0.98]);
        }
        // The edge of the cover is thick.
        const edge: Point[] = [[0, 1.03, z * 1.136], [side * 1.04, 0, z * 1.136], [side * 0.99, 0, z * 1.136], [0, 0.98, z * 1.136]];
        piece(leather, out ? edge.reverse() : edge, edge.map(() => at(0.03, 0.5)), WHITE, 1.3);
      }
    }
    // The round back of the book is the ridge.
    leather.tube([[0, 1.02, 0.51], [0, 1.02, -0.51]], 0.035, 7, RIDGE);
  });
const RIDGE = new THREE.Color('#ffffff');

// ------------------------------------------------------------------------- slates and sheets

/** A slate in its wooden frame, 34 wide and 17 high, its foot at y = 0; it leans back a little. */
export const slateBoard = (assets: Assets): string =>
  forge(assets, 'ink_slate', (bench) => {
    const [cloth, wood] = [bench('cloth'), bench('wood')];
    const lean = (y: number): number => -y * 0.14;
    piece(cloth, [[-17, 0, 0], [17, 0, 0], [17, 17, lean(17)], [-17, 17, lean(17)]], [[0, 17], [34, 17], [34, 0], [0, 0]], WHITE, [0.7, 0.7, 1.1, 1.1]);
    const frame = tones('#b98450', '#d8a468', '#94643c');
    wood.beam([-18, 0.2, 0], [18, 0.2, 0], 1.7, 1.7, frame[2] as Tone, 0.15);
    wood.beam([-18, 17.2, lean(17.2)], [18, 17.2, lean(17.2)], 1.7, 1.7, frame[1] as Tone, 0.15, 3);
    for (const x of [-17.4, 17.4]) wood.beam([x, -0.4, 0], [x, 17.9, lean(17.9)], 1.7, 1.7, frame[0] as Tone, 0.15, x);
    piece(wood, [[17, 0, -0.8], [-17, 0, -0.8], [-17, 17, lean(17) - 0.8], [17, 17, lean(17) - 0.8]], [[0, 17], [34, 17], [34, 0], [0, 0]], frame[2], 0.6);
  });

/** A sheet out of an exercise book that lies on the ground, 12 x 12, its corners curled up. */
export const loose = (assets: Assets, k: number): string =>
  forge(assets, `ink_loose_${k}`, (bench) => {
    const rng = new Random(`loose ${k}`);
    const [c0, c1, c2, c3] = [rng.range(0.5, 3.4), rng.range(0.2, 1.2), rng.range(0.4, 2.6), rng.range(0.2, 1.4)];
    const corner = (u: number, v: number, x: number, y: number, h: number): number => h * Math.max(0, 1 - Math.hypot(u - x, v - y) * 1.7) ** 2;
    bent(bench('cloth'), 7, 7, (u, v) => [(u - 0.5) * 12, 0.15 + corner(u, v, 0, 0, c0) + corner(u, v, 1, 0, c1) + corner(u, v, 1, 1, c2) + corner(u, v, 0, 1, c3) + 0.2 * Math.sin(u * 5 + k) * Math.sin(v * 4), (v - 0.5) * 12]);
  });

/** Crumpled paper: the boulders here. Radius 1. */
export const crumpled = (assets: Assets, k: number): string =>
  forge(assets, `ink_crumpled_${k}`, (bench) => {
    const m = bench('cloth');
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.getAttribute('position');
    const at = (i: number): Point => {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const r = 0.84 + 0.42 * fbm(x * 1.9 + k * 7, y * 1.9, z * 1.9, 2);
      return [x * r, y * r * 0.86, z * r];
    };
    for (let i = 0; i < p.count; i += 3) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      // What is written there runs around the ball, counted from the middle of this side.
      const middle = Math.atan2(x + p.getX(i + 1) + p.getX(i + 2), z + p.getZ(i + 1) + p.getZ(i + 2));
      const print = (k: number): Place => {
        const off = Math.atan2(p.getX(k), p.getZ(k)) - middle;
        return [0.5 + (middle + off - TAU * Math.round(off / TAU)) * 0.3, 0.5 - p.getY(k) * 0.4];
      };
      piece(m, [at(i), at(i + 1), at(i + 2)], [print(i), print(i + 1), print(i + 2)], WHITE, 0.72 + 0.3 * (0.5 + 0.5 * y) + 0.12 * Math.sin(x * 9 + z * 7));
    }
    g.dispose();
  });

/** A map pin with a head of glass that shines: the street lamps of this country. Its point is at y = 0. */
export const pin = (assets: Assets, k: number): string =>
  forge(assets, `ink_pin_${k}`, (bench) => {
    const tone = PINS[k % PINS.length] as Tone;
    bench('metal').lathe([0, 0, 0], [0, 1, 0], [[-1, 0.12], [0.5, 0.16], [9, 0.16], [9.2, 0.2]], 7, STEEL[1] as Tone);
    bench('glow').ball(0, 10.3, 0, 1.25, tone, 14, 10);
    bench('gold').lathe([0, 9, 0], [0, 1, 0], [[0, 0.3], [0.1, 0.7], [0.3, 0.72], [0.45, 0.4]], 12, BRASS[1] as Tone);
  });
export const PINS = tones('#ffb84e', '#ff7a5a', '#7fc8ff', '#c79aff');

/** Shavings of a pencil: they lie about like flowers with red edges. Radius 1, open towards +Y. */
export const shavings = (assets: Assets, k: number): string =>
  forge(assets, `ink_shavings_${k}`, (bench) => frill(bench('petal'), 1, LACQUER[k % 5] as Tone, 1.25, (x, y, z) => [x, z, -y]));

/** The curl that comes out of a sharpener, seen from the front: wood with an edge of lacquer. */
export function frill(m: Mesher, r: number, edge: Tone, turns: number, at: (x: number, y: number, z: number) => Point = (x, y, z) => [x, y, z]): void {
  const count = Math.round(26 * turns);
  const radii = [0.16, 0.5, 0.84, 1];
  const first = m.size;
  const wood = new THREE.Color();
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const w = t * turns * TAU;
    radii.forEach((k, j) => {
      // Pleated, and rising like a flight of stairs that winds.
      const scallop = j === 3 ? 0.035 * Math.cos(w * 9) : 0;
      const d = r * (k + scallop) * (0.82 + 0.18 * t);
      const lift = r * (0.5 * (1 - k) + 0.24 * t + 0.05 * k * Math.sin(w * 9));
      const p = at(Math.cos(w) * d, Math.sin(w) * d, lift);
      const o = at(Math.cos(w) * 0.4, Math.sin(w) * 0.4, 1);
      const l = Math.hypot(...o) || 1;
      wood.copy(CUT).multiplyScalar(0.82 + 0.16 * Math.sin(w * 9 + 1));
      m.vertex(...p, o[0] / l, o[1] / l, o[2] / l, t * 4, k, j === 3 ? edge : wood, j === 0 ? 0.55 : 0.9 + 0.1 * j);
    });
  }
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 3; j++) {
      const q = first + i * 4 + j;
      m.triangle(q, q + 1, q + 4);
      m.triangle(q + 1, q + 5, q + 4);
    }
  }
}

// --------------------------------------------------------------------------------- droppers

/** A glass dropper. Its mouth is at y = 0; the rubber is a model of its own because it is squeezed. */
export const dropper = (assets: Assets): string =>
  forge(assets, 'ink_dropper', (bench) => {
    bench('glass').lathe([0, 0, 0], [0, 1, 0], [[0, 0.62], [0.1, 0.8], [2.4, 0.95], [4.4, 1.7], [11, 1.75], [11.4, 2.1], [11.9, 2.1]], 18, (t) => glassTone.copy(GLASS[0] as Tone).lerp(GLASS[1] as Tone, t));
    bench('skin').lathe([0, 0, 0], [0, 1, 0], [[2.0, 0.5], [4.6, 1.36], [8.6, 1.42], [8.7, 0.01]], 14, FULL);
    bench('gold').lathe([0, 11.8, 0], [0, 1, 0], [[0, 2.2], [0.1, 2.5], [1.1, 2.5], [1.2, 2.2]], 18, BRASS[1] as Tone);
  });
const GLASS = tones('#8fb8e8', '#d8ecff');
const FULL = new THREE.Color('#1c1a70');
const glassTone = new THREE.Color();

/** The rubber of a dropper, its lower edge at y = 0. */
export const bulb = (assets: Assets): string =>
  forge(assets, 'ink_bulb', (bench) => {
    bench('skin').lathe([0, 0, 0], [0, 1, 0], [[0, 2.0], [0.2, 2.35], [1, 2.4], [1.4, 2.1], [2.6, 2.9], [5, 3.3], [7.2, 2.7], [8.6, 1.4], [9.1, 0.01]], 20, (t) => glassTone.set('#8c1f2c').lerp(BULB, Math.min(1, t * 1.6)));
  });
const BULB = new THREE.Color('#f05a50');

// ----------------------------------------------------------------------------- the paper shore

/** A fir folded from one sheet: tiers of pleats. 10 high, foot at y = 0. */
export const fir = (assets: Assets, k: number): string =>
  forge(assets, `ink_fir_${k}`, (bench) => {
    const m = bench('cloth');
    const sides = 28;
    const tiers = [[0.6, 4.4, 3.1], [2.9, 6.6, 2.5], [5.1, 8.4, 1.9], [7, 10.2, 1.3]] as const;
    tiers.forEach(([low, high, r], j) => {
      const turn = j * 0.4 + k;
      // One line of the exercise book runs once around each tier, above its lower edge.
      const line = (6.95 - j * 2) / 8;
      for (let i = 0; i < sides; i++) {
        const [p, q] = [(i / sides) * TAU + turn, ((i + 1) / sides) * TAU + turn];
        const [rp, rq] = i % 2 ? [r, r * 0.66] : [r * 0.66, r];
        const [yp, yq] = i % 2 ? [low, low + 0.5] : [low + 0.5, low];
        const [up, uq] = [1 - i / sides, 1 - (i + 1) / sides];
        piece(m, [[Math.cos(q) * rq, yq, Math.sin(q) * rq], [Math.cos(p) * rp, yp, Math.sin(p) * rp], [Math.cos(p) * 0.08, high, Math.sin(p) * 0.08]], [[uq, line], [up, line], [up, line - 0.2]], WHITE, i % 2 ? [0.74, 0.86, 0.96] : [1.06, 0.94, 1.02]);
      }
    });
    bench('skin').lathe([0, 0, 0], [0, 1, 0], [[-0.4, 0.55], [1.4, 0.42]], 7, PLAIN[2] as Tone);
  });

/** A swallow folded from paper, 3 units from wing to wing. */
export const swallow = (assets: Assets): string =>
  forge(assets, 'ink_swallow', (bench) => {
    const m = bench('cloth');
    for (const side of [-1, 1]) {
      const wing: Point[] = [[0, 0, 1.5], [0, 0.05, -0.9], [side * 1.6, 0.5, -0.7]];
      if (side < 0) wing.reverse();
      // One sees them from below, so that is the side with the writing.
      piece(m, wing, wing.map(([x, , z]): Place => [0.5 + x * 0.2, 0.6 - z * 0.16]), WHITE, 1.05);
      const keel: Point[] = [[0, 0, 1.5], [0, -0.5, -0.8], [side * 0.05, 0.05, -0.9]];
      if (side < 0) keel.reverse();
      piece(m, keel, keel.map(([, y, z]): Place => [0.5 - side * z * 0.16, 0.6 - y * 0.16]), WHITE, 0.75);
    }
  });

/** A ring of brass for the falls, with its middle at the origin. */
export function brassRing(m: Mesher, x: number, y: number, r: number, thick: number, front: number): void {
  m.tube(circle(x, y, r, 40, front), thick, 9, (t) => BRASS[Math.floor(t * 8) % 2] as Tone, { closed: true });
}
