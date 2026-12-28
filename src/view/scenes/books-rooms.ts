import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import type { Random } from '../../core/rng';
import type { Assets } from '../assets';
import type { Point, Tone } from '../mesher';
import { tones } from '../mesher';
import { CELL, column, cornice, gallery, ledge, panel, pilaster, plinth, rail, rowsOf, type RowStyle, shelf, WALNUT } from './books-kit';
import { carpet } from './books-print';
import { letterSign } from './books-things';
import { BRASS } from './clock-kit';
import { type Face, faces } from './room';
import { block, circle, forge, GOLD, plate } from './town-kit';

/** The rooms of the library, and what all of them share: windows, lamps, gates between two rooms. */

// ------------------------------------------------------------------------------ the site

/** How a model is put somewhere. `cast`: it throws a shadow. */
export interface Putting {
  far?: string;
  color?: THREE.Color;
  variant?: string;
  cast?: boolean;
  /** Outside: seen from far away. */
  wide?: boolean;
}

/**
 * What the rooms need from the scenery. Heights are measured from the level of a room, which is the height of
 * the way at its beginning: shelves and floors stay level when the way climbs a little.
 */
export interface Site {
  readonly assets: Assets;
  readonly path: FlightPath;
  readonly rng: Random;
  place(s: number, x: number, y: number, turn?: number, scale?: number | [number, number, number], tiltX?: number, tiltZ?: number): THREE.Matrix4;
  point(s: number, x: number, y: number): THREE.Vector3;
  put(model: string, s: number, place: THREE.Matrix4, how?: Putting): void;
  room(list: readonly Face[], from: number, to: number, step?: number, variant?: string): void;
  lamp(position: THREE.Vector3, color: string, radius: number, power: number, flicker?: number, halo?: number): void;
  halo(position: THREE.Vector3, size: number, color: string, power?: number): void;
  /** Light that falls from one place to another, seen in the dusty air. */
  shaft(s: number, from: THREE.Vector3, to: THREE.Vector3, color: string, power: number, wide: number): void;
  mist(places: readonly { position: THREE.Vector3; size: number }[], color: string, power: number): void;
  /** Something that is drawn only from near by; `reach` = its half length along the way. */
  stand(node: THREE.Object3D, s: number, reach?: number, far?: number, cast?: boolean): void;
  /** Something that has to be done in every picture while the hero is between two places. */
  each(from: number, to: number, live: (t: number, s: number, dt: number) => void): void;
  /** A nest of torn pages with three young books in it. */
  nest(s: number, place: THREE.Matrix4): void;
  /** Soldiers around an open book, drinking its ink. */
  drinkers(s: number, place: THREE.Matrix4): void;
}

/** A piece of the way in one room. */
export interface Span {
  from: number;
  to: number;
}

const DOWN = Math.PI / 2;
/** Turns a model on a wall towards the way. */
export const inward = (x: number): number => -Math.sign(x) * DOWN;

// ------------------------------------------------------------------------------ bookcases

/** A bookcase; its foot stands on a cupboard. */
export interface Rack {
  s: number;
  x: number;
  low: number;
  /** 0 = looks at the player, ±90° = looks across the way. */
  turn: number;
  cells: number;
  shelves: number;
  style?: RowStyle;
  /** Colour of the wood, and of the books. */
  wood?: THREE.Color;
  books?: THREE.Color;
  lean?: number;
  /** The end that is seen: +1 the right one, -1 the left one, as one looks at the books. 0 = a wall without ends. */
  end?: 1 | -1 | 0;
  crown?: boolean;
  foot?: number;
  scale?: number;
  /** Leaves out the shelves for which this is true. */
  open?(column: number, height: number): boolean;
  /** Shelf (counted from below) in which somebody nests instead. */
  nests?: readonly number[];
}

const local = new THREE.Matrix4();
const spot = new THREE.Matrix4();

export function rack(site: Site, o: Rack): void {
  const { assets, rng } = site;
  const { s, cells, shelves, low, wood, books, style = 'mixed', end = 0, crown = true, foot = 14, scale = 1 } = o;
  const base = site.place(s, o.x, low, o.turn, scale, 0, o.lean ?? 0);
  const put = (model: string, x: number, y: number, z: number, how: Putting = {}, turn = 0): void => {
    local.makeRotationY(turn).setPosition(x, y, z);
    site.put(model, s, spot.multiplyMatrices(base, local), how);
  };
  const rows = rowsOf(assets, style);
  const frame = shelf(assets);
  const post = column(assets);
  const half = (cells * CELL.wide) / 2 + 1;
  const tint = wood ? { color: wood } : {};
  let last = -1;
  for (let j = 0; j < shelves; j++) {
    const y = j * CELL.tall;
    const height = low + y * scale;
    // Brightest where the lamps hang.
    const light = THREE.MathUtils.lerp(0.66, 1.16, THREE.MathUtils.smoothstep(height, -52, -4)) * THREE.MathUtils.lerp(1, 0.74, THREE.MathUtils.smoothstep(height, 18, 58));
    for (let i = 0; i < cells; i++) {
      const x = (i - (cells - 1) / 2) * CELL.wide;
      if (o.open?.(i, height)) continue;
      put(frame.near, x, y, 0, { far: frame.far, cast: true, ...tint });
      if (o.nests?.includes(j)) {
        local.makeTranslation(x, y, -3.2);
        site.nest(s, new THREE.Matrix4().multiplyMatrices(base, local));
        continue;
      }
      let k = rng.int(0, rows.length - 1);
      if (k === last) k = (k + 1) % rows.length;
      last = k;
      const row = rows[k] as (typeof rows)[number];
      const color = new THREE.Color(light * rng.range(0.9, 1.14), light * rng.range(0.9, 1.06), light * rng.range(0.88, 1.08));
      put(row.near, x, y, 0, { far: row.far, variant: 'books', color: books ? color.multiply(books) : color });
    }
    if (end !== 0) {
      put(post.near, end * (half + 0.1), y, 0.2, { far: post.far, cast: true, ...tint });
      put(panel(assets), end * half, y, -CELL.deep / 2, { cast: true, ...tint }, end * DOWN);
    }
    if (j > 0 && j % 4 === 0 && !o.open) put(ledge(assets, cells), 0, y, 0, tint);
  }
  if (crown) put(cornice(assets, cells), 0, shelves * CELL.tall, 0, { cast: true, ...tint });
  if (foot > 0) put(plinth(assets, cells, foot), 0, 0, 0, tint);
}

// --------------------------------------------------------------------------- lamps and light

/** A lamp on a bracket: its light is at the origin, its wall behind it. The glass is milky and round like a moon. */
export const sconce = (assets: Assets): string =>
  forge(assets, 'library_sconce', (bench) => {
    const metal = bench('metal');
    bench('glow').ball(0, 0, 0, [0.86, 0.94, 0.86], new THREE.Color('#ffb861'), 12, 9);
    metal.lathe([0, -0.78, 0], [0, -1, 0], [[-0.14, 0.62], [0, 0.7], [0.2, 0.62], [0.5, 0.2], [0.9, 0.26], [1.1, 0.001]], 10, BRASS[1] as Tone);
    metal.lathe([0, 0.74, 0], [0, 1, 0], [[0, 0.5], [0.12, 0.54], [0.3, 0.2], [0.62, 0.14], [0.8, 0.001]], 10, BRASS[1] as Tone);
    metal.tube([[0, -1.1, 0], [0, -1.9, -0.5], [0, -1.8, -1.5], [0, -0.9, -2.2]], 0.17, 6, BRASS[0] as Tone);
    metal.lathe([0, -0.9, -2.5], [0, 0, 1], [[0, 0.001], [0.001, 0.8], [0.26, 0.72], [0.3, 0.3], [0.5, 0.001]], 12, BRASS[2] as Tone);
  });

/** A small lamp on the post of a balustrade. */
export const postLamp = (assets: Assets): string =>
  forge(assets, 'library_post_lamp', (bench) => {
    const metal = bench('metal');
    bench('glow').ball(0, 2.3, 0, [0.62, 0.7, 0.62], new THREE.Color('#ffb861'), 9, 7);
    metal.lathe([0, 0, 0], [0, 1, 0], [[0, 0.62], [0.2, 0.62], [0.4, 0.2], [1.3, 0.16], [1.5, 0.44], [1.7, 0.4]], 8, BRASS[1] as Tone);
    metal.lathe([0, 2.86, 0], [0, 1, 0], [[0, 0.36], [0.2, 0.3], [0.5, 0.06], [0.7, 0.001]], 8, BRASS[1] as Tone);
  });

/** An arch as outline, from its foot at the left over the top to the foot at the right. */
export const archLine = (wide: number, tall: number, count = 14, y = 0): [number, number][] => {
  const spring = tall - wide;
  return [[-wide, y], ...Array.from({ length: count + 1 }, (_, i): [number, number] => {
    const a = Math.PI - (i / count) * Math.PI;
    return [Math.cos(a) * wide, y + spring + Math.sin(a) * wide];
  }), [wide, y]];
};

/**
 * A tall window, its sill at the origin, looking to +Z. The panes shine by themselves: `cold` in moonlight, otherwise
 * with a lamp behind them.
 */
export const tallWindow = (assets: Assets, wide: number, tall: number, cold = true): string =>
  forge(assets, `library_window_${wide}_${tall}_${cold ? 'cold' : 'warm'}`, (bench) => {
    const frame = bench('wood');
    const glass = bench('window');
    const gold = bench('gold');
    const w = wide / 2;
    const spring = tall - w;
    const columns = 6;
    const rows = Math.round(spring / (wide / columns) / 1.25);
    const shades = cold ? tones('#5f8cff', '#7fa8ff', '#4b74ea', '#93b8ff') : tones('#ffb350', '#ffc36c', '#ff9f3c', '#ffd188');
    const light = cold ? 0.34 : 0.6;
    const span = (y: number): number => (y <= spring ? w : Math.sqrt(Math.max(0, w * w - (y - spring) ** 2)));
    const all = rows + 4;
    const high = (j: number): number => (j <= rows ? (j / rows) * spring : spring + ((j - rows) / 4) * w * 0.998);
    for (let j = 0; j < all; j++) {
      const [y0, y1] = [high(j), high(j + 1)];
      for (let i = 0; i < columns; i++) {
        const at = (k: number, y: number): number => Math.min(span(y), Math.max(-span(y), -w + (k / columns) * wide));
        const quad = [[at(i, y0), y0, 0], [at(i + 1, y0), y0, 0], [at(i + 1, y1), y1, 0], [at(i, y1), y1, 0]] as unknown as [Point, Point, Point, Point];
        if (quad[1][0] - quad[0][0] < 0.05 && quad[2][0] - quad[3][0] < 0.05) continue;
        const k = light * (0.6 + 0.55 * ((y0 + y1) / 2 / tall)) * (0.82 + 0.3 * ((i * 7 + j * 5) % 4) * 0.33);
        glass.quad(quad, shades[(i * 3 + j * 2) % 4] as Tone, k);
      }
      if (j > 0) frame.beam([-span(y0), y0, 0.2], [span(y0), y0, 0.2], j === rows ? 1 : 0.36, 0.5, WALNUT[0] as Tone, 0.05);
    }
    for (let i = 1; i < columns; i++) {
      const x = -w + (i / columns) * wide;
      frame.beam([x, 0, 0.24], [x, spring + Math.sqrt(Math.max(0, w * w - x * x)), 0.24], i === columns / 2 ? 0.9 : 0.36, 0.5, WALNUT[0] as Tone, 0.05);
    }
    const line = archLine(w + 0.9, tall + 0.9).map(([x, y]): Point => [x, y, 0.5]);
    frame.tube(line, 1.25, 7, WALNUT[1] as Tone);
    gold.tube(archLine(w - 0.1, tall - 0.1).map(([x, y]): Point => [x, y, 0.75]), 0.2, 5, GOLD[1] as Tone);
    gold.tube(archLine(w + 2.1, tall + 2.1).map(([x, y]): Point => [x, y, 0.7]), 0.24, 5, GOLD[0] as Tone);
    block(frame, 0, -1.8, 1, wide + 7, 1.8, 3.4, WALNUT[3] as Tone, 0.3);
  });

/** A heavy curtain in folds, gathered with a golden cord. It hangs from the origin, 1 = to the right of a window. */
export const drape = (assets: Assets, tall: number, side: 1 | -1, color: string): string =>
  forge(assets, `library_drape_${tall}_${side}_${color}`, (bench) => {
    const cloth = bench('cloth');
    const tone = new THREE.Color(color);
    const [columns, rows] = [18, 8];
    // Narrow where the cord is, wide above and below.
    const spread = (t: number): number => 7.4 - 4.6 * Math.exp(-(((t - 0.6) / 0.17) ** 2)) - 1.2 * t;
    const at = (i: number, j: number): Point => {
      const [u, t] = [i / columns, j / rows];
      return [side * (u * spread(t) + 0.6 * t), -t * tall, 1.2 + 0.72 * Math.sin(u * 27 + t * 1.6)];
    };
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++) {
        const fold = (k: number): number => 0.62 + 0.42 * Math.sin((k / columns) * 27 + 0.6);
        const quad = [at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)] as const;
        const light = [fold(i), fold(i + 1), fold(i + 1), fold(i)] as const;
        if (side > 0) cloth.quad(quad, tone, light);
        else cloth.quad([quad[1], quad[0], quad[3], quad[2]], tone, [light[1], light[0], light[3], light[2]]);
      }
    }
    const gold = bench('gold');
    const y = -0.6 * tall;
    gold.tube(Array.from({ length: 9 }, (_, i): Point => [side * (i / 8) * 3.2, y - 0.6 * Math.sin((i / 8) * Math.PI), 2.4 * Math.sin((i / 8) * Math.PI * 0.94 + 0.1) + 0.3]), 0.34, 6, GOLD[1] as Tone);
    gold.lathe([side * 0.6, y - 0.4, 2], [0, -1, 0], [[0, 0.24], [0.6, 0.5], [0.9, 0.36], [1.2, 0.5], [3.4, 0.74], [3.41, 0.001]], 8, GOLD[0] as Tone);
  });

// ------------------------------------------------------------------------------ gates

/** The opening of a gate between two rooms: half width, and heights of its sill and its top above the way. */
export const GATE = { wide: 15, low: -13, high: 17 };

/** The carved frame of a gate, on two columns, its opening around the origin. It looks to +Z. */
const gateFrame = (assets: Assets): string =>
  forge(assets, 'library_gate', (bench) => {
    const wood = bench('wood');
    const gold = bench('gold');
    const { wide: w, low, high } = GATE;
    const tall = high - low;
    const arch = (r: number, z: number): Point[] => archLine(w + r, tall + r, 20, low).map(([x, y]): Point => [x, y, z]);
    // The arch in three steps, each a little farther out.
    wood.tube(arch(0.6, 0.6), 1.05, 8, WALNUT[3] as Tone);
    gold.tube(arch(-0.3, 1.2), 0.3, 6, GOLD[1] as Tone);
    wood.tube(arch(2.6, 1), 1.25, 8, WALNUT[0] as Tone);
    gold.tube(arch(4, 0.9), 0.34, 6, GOLD[0] as Tone);
    wood.tube(arch(5.2, 0.3), 1, 8, WALNUT[1] as Tone);
    // The reveal: how thick the wall is.
    const line = archLine(w, tall, 20, low);
    line.slice(1).forEach(([x1, y1], i) => {
      const [x0, y0] = line[i] as [number, number];
      wood.quad([[x0, y0, 0.4], [x1, y1, 0.4], [x1, y1, -8], [x0, y0, -8]], WALNUT[2] as Tone, [1, 1, 0.5, 0.5]);
    });
    // The keystone: an open book of gold, with a moon above it.
    for (const side of [-1, 1]) {
      const page = Array.from({ length: 7 }, (_, i): [number, number] => { const t = i / 6; return [side * t * 4.4, high + 4.2 + Math.sin(t * Math.PI * 0.8) * 0.9]; });
      page.slice(1).forEach(([x1, y1], i) => {
        const [x0, y0] = page[i] as [number, number];
        const quad = [[x0, y0 - 3.2, 3], [x1, y1 - 3.2, 3], [x1, y1, 2.2], [x0, y0, 2.2]] as unknown as [Point, Point, Point, Point];
        gold.quad(side > 0 ? quad : [quad[1], quad[0], quad[3], quad[2]], GOLD[1] as Tone, 0.8 + 0.3 * (i / 6));
      });
      const curl = Array.from({ length: 18 }, (_, i): Point => {
        const t = i / 17;
        const a = t * 7.4;
        const r = 2.5 * (1 - t * 0.86);
        return [side * (7.6 + Math.cos(a) * r), high + 3.6 + Math.sin(a) * r, 2];
      });
      gold.tube(curl, (t) => 0.5 - 0.26 * t, 6, GOLD[0] as Tone);
      // The columns beside the opening.
      const x = side * (w + 8.6);
      wood.tube(Array.from({ length: 26 }, (_, i): Point => [x, low - 3 + (i / 25) * (tall - 2), 2.4]), 1.75, 12, WALNUT[1] as Tone, { bump: (t, a) => 1 + 0.2 * Math.cos(2 * a - t * Math.PI * 8) });
      gold.tube(Array.from({ length: 40 }, (_, i): Point => { const t = i / 39; const a = t * Math.PI * 4 + Math.PI / 2; return [x + Math.sin(a) * 1.55, low - 3 + t * (tall - 2), 2.4 + Math.cos(a) * 1.55]; }), 0.2, 4, GOLD[1] as Tone);
      const top = high - 5;
      gold.lathe([x, top, 2.4], [0, 1, 0], [[0, 1.5], [0.3, 2.2], [0.8, 1.7], [2.6, 2.7], [3, 2.9], [3.4, 2.4]], 14, GOLD[1] as Tone);
      block(wood, x, top + 3.2, 1.6, 7, 2.2, 6.4, WALNUT[3] as Tone, 0.3);
      block(wood, x, low - 6, 1.6, 6.6, 3.4, 6.2, WALNUT[0] as Tone, 0.3);
      gold.lathe([x, low - 2.7, 2.4], [0, 1, 0], [[0, 2.5], [0.4, 2.7], [0.8, 2]], 14, BRASS[1] as Tone);
      gold.ball(x, top + 7.3, 2, 1.9, GOLD[0] as Tone, 12, 9);
    }
    gold.tube(circle(0, high + 8.4, 1.9, 18, 2.2).slice(3, 16).map(([x, y, z]): Point => [x, y, z]), (t) => 0.12 + 0.62 * Math.sin(t * Math.PI), 6, GOLD[1] as Tone);
  });

/** Closes a room with a wall of books that has a gate in its middle. `box` is the size of the room. */
export function bookGate(site: Site, s: number, box: { half: number; floor: number; top: number }, colours: { wood?: THREE.Color; books?: THREE.Color } = {}, lamp = '#ffb35a'): void {
  const { assets, path } = site;
  const f = path.frame(s);
  const level = f.py - site.point(s, 0, 0).y;
  const count = Math.ceil(box.half / CELL.wide);
  const low = box.floor + 14;
  const shelves = Math.max(1, Math.round((box.top - low) / CELL.tall));
  for (let i = -count; i < count; i++) {
    const x = (i + 0.5) * CELL.wide;
    const middle = Math.abs(x) < GATE.wide;
    const open = (_: number, y: number): boolean => middle && y + CELL.tall > level + GATE.low + 1 && y < level + GATE.high - 1;
    rack(site, { s, x, low, turn: 0, cells: 1, shelves, crown: false, open, ...colours });
    if (i > -count) site.put(pilaster(assets), s, site.place(s, x - CELL.wide / 2, level + GATE.high, 0, [1, 2.4, 1]), colours.wood ? { color: colours.wood } : {});
  }
  site.put(gateFrame(assets), s - 1.6, site.place(s - 1.6, 0, level), { cast: true, ...(colours.wood ? { color: colours.wood } : {}) });
  for (const x of [-1, 1]) {
    const at = site.place(s - 5.4, x * (GATE.wide + 8.6), level + 1);
    site.put(sconce(assets), s - 5.4, at);
    site.lamp(new THREE.Vector3().setFromMatrixPosition(at), lamp, 40, 1.9, 0.08, 7);
  }
}

// ------------------------------------------------------------------------------ the canyon

/** What makes one canyon different from the next. */
export interface CanyonLook {
  half: number;
  floor: number;
  top: number;
  /** Nearest and farthest place where a bookcase that stands across the canyon ends. */
  edge: readonly [number, number];
  wood?: THREE.Color;
  books?: THREE.Color;
  style?: RowStyle;
  lamp: string;
  moon: string;
  /** Colour of curtains and carpets. */
  cloth: string;
  /** Heights of the galleries and of the rails for the ladders. */
  galleries: readonly number[];
  rails: readonly number[];
  mist: string;
  /** Who else lives here. */
  guests?: 'nests' | 'soldiers';
  /** The first letter of the alphabet on the signs here. */
  letters?: number;
}

/** Shelves like cliffs on both sides, bookcases that stand out of them like rocks, windows with moonlight, and a deep, deep floor. */
export function canyon(site: Site, { from, to }: Span, look: CanyonLook): void {
  const { assets, rng } = site;
  const { half, floor, top, wood, books, style = 'mixed' } = look;
  const colours = { ...(wood ? { wood } : {}), ...(books ? { books } : {}) };
  const tint = wood ? { color: wood } : {};
  const tiles = 8;
  site.room(
    [
      { a: [half, top], b: [half, floor], stuff: 'wood', tone: '#5a3d30', shade: [0.7, 0.36] },
      ...Array.from({ length: tiles }, (_, i): Face => ({ a: [half - (2 * half * i) / tiles, floor], b: [half - (2 * half * (i + 1)) / tiles, floor], stuff: 'stone', tone: '#b0a6a2', piece: (n) => ((n + i) % 2 ? 0.26 : 1) })),

      { a: [-half, floor], b: [-half, top], stuff: 'wood', tone: '#5a3d30', shade: [0.36, 0.7] },
    ],
    from,
    to,
    10.5,
  );
  site.room([{ a: [9, floor + 0.2], b: [-9, floor + 0.2], stuff: 'cloth', tone: '#ffffff' }], from, to, 10.5, carpet(look.cloth, 18));
  site.room(faces([[-half, top], [-half * 0.72, top + 17], [0, top + 25], [half * 0.72, top + 17], [half, top]], { stuff: 'cloth', tone: '#ffffff' }), from, to, 10.5, 'heaven');
  const low = floor + 14;
  const all = Math.floor((top - low) / CELL.tall);
  const front = half - 7.8;
  for (const side of [-1, 1] as const) {
    const windows: number[] = [];
    let signs = 0;
    let k = side > 0 ? 0 : 2;
    for (let s = from + 14; s < to - 24; k++) {
      const long = Math.min(k % 5 === 3 ? 65 : 52, to - 12 - s);
      const kind = (['high', 'high', 'window', 'low', 'high', 'high', 'low'] as const)[k % 7] as 'high' | 'low' | 'window';
      const edge = rng.range(...look.edge);
      if (kind !== 'window') {
        const thirsty = look.guests === 'soldiers' && kind === 'low' && s > (from + to) / 2 - 120;
        const shelves = kind === 'high' ? all - rng.int(0, 2) : Math.floor((-9 - low) / CELL.tall) + (thirsty ? 0 : rng.int(0, 1));
        // A little above the way, where one sees them well.
        const level = Math.ceil((2 - low) / CELL.tall);
        const nests = look.guests === 'nests' && kind === 'high' ? (k % 2 ? [level] : [level + 1, level - 2]) : [];
        rack(site, { s, x: side * (edge + CELL.wide / 2 + 1), low, turn: 0, cells: 1, shelves, end: -side as 1 | -1, lean: rng.range(-0.013, 0.013), style, nests, ...colours });
        if (thirsty) site.drinkers(s, site.place(s - 1, side * (edge + CELL.wide / 2 + 0.5), low + shelves * CELL.tall + 4.1, side * 0.3));
        if (look.letters !== undefined && kind === 'high') {
          // The alphabet, in order: the librarians have to find things again.
          const sign = letterSign(look.letters + signs++ * 2 + (side > 0 ? 1 : 0), side);
          sign.applyMatrix4(site.place(s - 0.2, side * edge, side > 0 ? 12.4 : 11));
          site.stand(sign, s, 4, 210);
        }
        if (half - edge > 24) rack(site, { s: s + 0.6, x: side * (edge + CELL.wide * 1.5 + 2), low, turn: 0, cells: 1, shelves: Math.max(2, shelves - rng.int(1, 3)), end: 0, style, ...colours });
        if (kind === 'high') {
          const at = site.place(s - 2.7, side * (edge + 0.9), 3.4);
          site.put(sconce(assets), s, at);
          site.lamp(new THREE.Vector3().setFromMatrixPosition(at), look.lamp, 36, 1.75, 0.08, 6);
        }
      }
      if (kind === 'window') windows.push(s + 22);
      s += long;
    }
    // The wall behind, one bookcase beside the other.
    const wide = CELL.wide * 2;
    const count = Math.floor((to - 4 - from) / wide);
    for (let i = 0; i < count; i++) {
      const at = from + 2 + (i + 0.5) * ((to - 4 - from) / count);
      const under = windows.some((w) => Math.abs(w - at) < wide / 2);
      const parapet = Math.max(1, Math.floor((-7 - low) / CELL.tall));
      rack(site, { s: at, x: side * front, low, turn: inward(side), cells: 2, shelves: under ? parapet : all, end: 0, crown: under, style, ...colours });
      for (let y = low; y < top - 12; y += CELL.tall) site.put(pilaster(assets), at, site.place(at - wide / 2, side * (front + 0.2), y, inward(side)), tint);
      if (!under) continue;
      const [broad, tall] = [20, Math.min(60, top - 8)];
      const sill = low + parapet * CELL.tall + 5.6;
      site.put(tallWindow(assets, broad, tall), at, site.place(at, side * (half - 0.8), sill, inward(side)));
      for (const hand of [-1, 1] as const) site.put(drape(assets, tall + 4, hand, look.cloth), at, site.place(at - side * hand * (broad / 2 - 3), side * (half - 2.4), sill + tall + 3, inward(side)));
      site.halo(site.point(at, side * (half - 4), sill + tall * 0.5), 34, look.moon, 0.16);
      // The moon shines in from the right.
      if (side > 0) site.shaft(at + 20, site.point(at, half - 3, sill + tall * 0.66), site.point(at + 46, -half * 0.55, floor + 6), look.moon, 0.62, 8);
    }
    for (let s = from + CELL.wide / 2, n = 0; s < to - 4; s += CELL.wide, n++) {
      look.galleries.forEach((y, i) => {
        const walk = gallery(assets);
        site.put(walk.near, s, site.place(s, side * (front - 5.4), y, inward(side)), { far: walk.far, ...tint });
        if ((n + i * 2) % 4 === 0) {
          const at = s + side * (CELL.wide / 2 - 0.2);
          site.put(postLamp(assets), at, site.place(at, side * (front - 4.7), y + 9.8));
          site.halo(site.point(at, side * (front - 4.7), y + 12.1), 4.6, look.lamp, 1);
        }
      });
      for (const y of look.rails) site.put(rail(assets), s, site.place(s, side * front, y, inward(side)));
    }
  }
  // Bridges from one side to the other, high above and far below.
  for (let s = from + 120, k = 0; s < to - 60; s += 150, k++) site.put(bridge(assets, front - 5.4), s, site.place(s, 0, k % 2 ? -36 : 27), { ...tint, cast: true });
  const mist = Array.from({ length: Math.round((to - from) / 9) }, () => ({ position: site.point(rng.range(from, to), rng.range(-half * 0.7, half * 0.7), rng.range(floor + 6, floor + 30)), size: rng.range(14, 26) }));
  site.mist(mist, look.mist, 0.34);
}

/** A bridge between two galleries, `half` = its half length. It is seen from the front. */
const bridge = (assets: Assets, half: number): string =>
  forge(assets, `library_bridge_${Math.round(half)}`, (bench) => {
    const wood = bench('wood');
    const gold = bench('gold');
    block(wood, 0, -1, -2.5, half * 2, 1, 5, WALNUT[0] as Tone, 0.14);
    wood.tube([[-half, -0.5, 0.1], [half, -0.5, 0.1]], 0.62, 8, WALNUT[3] as Tone, { caps: false });
    const n = 18;
    // The arch below it.
    const under = (x: number): number => -1.2 - 7.4 * (Math.abs(x) / half) ** 2.4;
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [-half + (i / n) * half * 2, -half + ((i + 1) / n) * half * 2];
      wood.quad([[x0, under(x0), 0], [x1, under(x1), 0], [x1, -1, 0], [x0, -1, 0]], WALNUT[1] as Tone, [0.7, 0.7, 1, 1]);
      wood.quad([[x0, under(x0), -5], [x1, under(x1), -5], [x1, under(x1), 0], [x0, under(x0), 0]], WALNUT[2] as Tone, 0.55);
    }
    gold.tube(Array.from({ length: n + 1 }, (_, i): Point => { const x = -half + (i / n) * half * 2; return [x, under(x) + 0.1, 0.2]; }), 0.26, 5, GOLD[1] as Tone);
    const posts = Math.round(half / 1.7);
    for (let i = 0; i <= posts; i++) {
      const x = -half + (i / posts) * half * 2;
      wood.lathe([x, 0, -0.7], [0, 1, 0], [[0, 0.66], [0.6, 0.66], [0.9, 0.38], [2.2, 0.78], [3.4, 0.62], [5.2, 0.3], [6, 0.5], [6.4, 0.3], [7.2, 0.56]], 6, WALNUT[1] as Tone);
    }
    wood.beam([-half, 7.7, -0.7], [half, 7.7, -0.7], 0.9, 1.5, WALNUT[3] as Tone, 0.24);
    // A lamp hangs under its middle.
    bench('metal').tube([[0, -1, -1], [0, -5, -1]], 0.12, 4, BRASS[0] as Tone);
    bench('glow').ball(0, -6, -1, [1, 1.1, 1], new THREE.Color('#ffb861'), 10, 8);
    bench('metal').lathe([0, -5.2, -1], [0, 1, 0], [[-0.3, 1.1], [0, 0.9], [0.6, 0.2], [0.8, 0.001]], 10, BRASS[1] as Tone);
    plate(gold, circle(0, 0, 1.7, 14).map(([x, y]): [number, number] => [x, y - 2.6]), 0.4, 0.5, GOLD[1] as Tone);
  });
