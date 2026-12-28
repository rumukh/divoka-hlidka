import * as THREE from 'three';

import { emptyFrame } from '../../core/path';
import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { type Point, type Tone, tones } from '../mesher';
import { transform, transformAlong } from '../scatter';
import { surface } from '../surface';
import type { Site, Span } from './blot-kit';
import { ballModel, biscuitModel, BRASS, HAMS, hamModel, JAR, JARS, jarModel, made, PAGE, pageModel, PAPER, pencilModel, RULER, rulerModel, signBoard, STEEL, TIMBER } from './blot-props';
import { post, type Word } from './blot-print';
import { beltRubber } from './blot-things';
import { type Bench, block, forge } from './town-kit';

/** What lies, stands and hangs about in every room of the den. */

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

/** Colours of cushions, books and rags. */
export const RAGS = ['#a83248', '#c0802c', '#2f6a7c', '#5a3c84', '#b05038', '#3a7050', '#2f4688'] as const;

// ------------------------------------------------------------------------------------- models

/** An enamel lamp shade on its cable: the bulb hangs at the origin. */
export const shadeModel = (assets: Assets): string =>
  forge(assets, 'den_shade', (bench) => {
    const skin = bench('skin');
    skin.lathe([0, 0, 0], [0, 1, 0], [[-0.5, 2.9], [-0.35, 3], [0.6, 2.1], [1.5, 1], [2.2, 0.7], [2.8, 0.62], [2.9, 0.001]], 20, tones('#3c7a68')[0] as Tone);
    skin.lathe([0, 0, 0], [0, -1, 0], [[0.45, 2.88], [-0.55, 2], [-1.4, 0.9], [-1.5, 0.001]], 20, PAPER[2] as Tone);
    bench('glow').ball(0, 0.1, 0, [0.72, 0.9, 0.72], new THREE.Color('#ffd27a'), 10, 8);
    bench('gold').lathe([0, 0, 0], [0, 1, 0], [[2.7, 0.64], [2.9, 0.8], [3.3, 0.8], [3.5, 0.4]], 14, BRASS[1] as Tone);
    bench('cloth').tube([[0, 3.4, 0], [0.1, 30, 0]], 0.12, 5, tones('#3a2c38')[0] as Tone, { caps: false });
  });

/** A tin with a wet stamp pad, 9 wide; its lid stands open behind it. Two colours of ink. */
export const padModel = (assets: Assets, kind: number): string =>
  forge(assets, `den_pad_${kind % 3}`, (bench) => {
    const tone = tones('#2a3cc8', '#c81e3c', '#1c8a62')[kind % 3] as Tone;
    const tin = bench('metal');
    const paint = tones('#2f4a7c', '#8c2434', '#2c5a4c')[kind % 3] as Tone;
    block(tin, 0, 0, 0, 9, 1.1, 6, STEEL[0] as Tone, 0.14);
    block(bench('glass'), 0, 1, 0, 8.2, 0.42, 5.2, tone, 0.2);
    const skin = bench('skin');
    // The lid leans back.
    skin.quad([[-4.6, 1, -3.1], [4.6, 1, -3.1], [4.6, 6.6, -5.1], [-4.6, 6.6, -5.1]], paint, [0.7, 0.7, 1, 1]);
    skin.quad([[4.6, 1, -3.4], [-4.6, 1, -3.4], [-4.6, 6.6, -5.4], [4.6, 6.6, -5.4]], paint, 0.6);
    for (const x of [-4.6, 4.6]) skin.quad(x > 0 ? [[x, 1, -3.1], [x, 1, -3.4], [x, 6.6, -5.4], [x, 6.6, -5.1]] : [[x, 1, -3.4], [x, 1, -3.1], [x, 6.6, -5.1], [x, 6.6, -5.4]], paint, 0.8);
    skin.quad([[-4.6, 6.6, -5.1], [4.6, 6.6, -5.1], [4.6, 6.6, -5.4], [-4.6, 6.6, -5.4]], paint, 1.2);
    // It has run over.
    bench('glass').lathe([3.2, 0, 3.4], [0, 1, 0], [[0, 2.2], [0.14, 1.9], [0.2, 0.001]], 16, tone, (_t, a) => 1 + 0.2 * Math.sin(a * 3) + 0.08 * Math.sin(a * 7));
  });

/** A cog wheel of brass, radius 1, with its axle along Z. */
export const gearModel = (assets: Assets, teeth: 12 | 18): string =>
  forge(assets, `den_gear_${teeth}`, (bench) => {
    const gold = bench('gold');
    const n = teeth * 4;
    const rim = Array.from({ length: n }, (_, i): [number, number] => { const a = (i / n) * TAU; const w = [0.86, 1, 1, 0.86][i % 4] as number; return [Math.cos(a) * w, Math.sin(a) * w]; });
    const d = 0.14;
    rim.forEach(([x, y], i) => {
      const [p, q] = rim[(i + 1) % n] as [number, number];
      const inner = (u: number, v: number): Point => { const l = Math.hypot(u, v); return [(u / l) * 0.66, (v / l) * 0.66, d]; };
      gold.quad([[x, y, d], [p, q, d], inner(p, q), inner(x, y)], BRASS[1] as Tone, [1.05, 1.05, 0.9, 0.9]);
      gold.quad([[p, q, d], [x, y, d], [x, y, -d], [p, q, -d]], BRASS[0] as Tone, 0.7);
    });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; gold.beam([0, 0, 0], [Math.cos(a) * 0.7, Math.sin(a) * 0.7, 0], 0.13, 0.18, BRASS[0] as Tone, 0.02); }
    gold.lathe([0, 0, 0], [0, 0, 1], [[-0.3, 0.12], [0.18, 0.24], [0.3, 0.2], [0.34, 0.001]], 14, BRASS[2] as Tone);
    gold.lathe([0, 0, 0], [0, 0, 1], [[-d, 0.67], [d + 0.02, 0.67], [d + 0.04, 0.7]], 30, BRASS[1] as Tone);
  });

/** A girder of steel, 20 long (along Z), 1.6 high. */
export const girderModel = (assets: Assets): string =>
  forge(assets, 'den_girder', (bench) => {
    const steel = bench('metal');
    const [tone, light] = tones('#6a7896', '#8c9ab8') as [Tone, Tone];
    for (const y of [-0.7, 0.7]) steel.beam([0, y, 10], [0, y, -10], 1.3, 0.24, light, 0.04);
    for (let i = 0; i < 8; i++) {
      const z = 10 - i * 2.5;
      steel.beam([0, -0.6, z], [0, 0.6, z - 1.25], 0.2, 0.2, tone, 0.02);
      steel.beam([0, 0.6, z - 1.25], [0, -0.6, z - 2.5], 0.2, 0.2, tone, 0.02);
    }
    for (let i = 0; i <= 8; i++) for (const y of [-0.7, 0.7]) bench('gold').ball(0.5, y + 0.14, 10 - i * 2.5, 0.13, BRASS[1] as Tone, 5, 3);
  });

// -------------------------------------------------------------------------------- arrangements

/** A frame of two pencils with a ruler on top: what holds the burrow up. `wide`: half of its width, `high`: height of the ruler. */
export function prop(site: Site, s: number, wide: number, high: number, low: number, kind: number, word?: Word): void {
  const { assets } = site;
  const long = high - low + 1;
  const k = long / 40;
  const slim = Math.max(0.62, Math.min(1.05, k * 1.15));
  for (const side of [-1, 1]) site.put(pencilModel(assets, kind + (side > 0 ? 1 : 0)), s, site.place(s, side * wide, low - 0.6, kind, [slim, k, slim], 0, side * 0.045));
  site.put(rulerModel(assets), s, site.place(s, 0.6 * Math.sin(kind * 2), high + 0.6, 0, [(wide * 2 + 5) / 40, 0.72 * slim, 1.5], 0, 0.035 * Math.sin(kind * 3.7)), { variant: RULER });
  if (word) {
    const board = signBoard(word, 3.4, (['blue', 'red', 'wood'] as const)[kind % 3] as 'blue', 0);
    site.spot(s, 0, high - 2.6 * slim, board.position).addScaledVector(new THREE.Vector3(Math.sin(site.path.heading(s)), 0, -Math.cos(site.path.heading(s))), -1.6);
    board.rotation.set(0, -site.path.heading(s), 0.05 * Math.sin(kind * 5 + 1));
    site.stand(board, s, 6, 250);
  }
}

/** A candle in a bottle that stands somewhere and gives light. */
export function candle(site: Site, s: number, x: number, y: number, size = 1, light = true, color = '#ffa648'): void {
  site.put('den_bottle', s, site.place(s, x, y, s, size));
  const p = site.spot(s, x, y + 11.9 * size);
  if (light) site.lamp(p, color, 42, 1.15, 0.28, 5.4 * size);
  else site.halo(p, 4.4 * size, color, 0.6);
}

/** Lamps that hang from the ceiling. */
export function hangingLamp(site: Site, s: number, x: number, y: number, light = true): void {
  site.put(shadeModel(site.assets), s, site.place(s, x, y, 0, 1));
  const p = site.spot(s, x, y - 0.6);
  if (light) site.lamp(p, '#ffc06a', 44, 1.2, 0.05, 6);
  else site.halo(p, 5, '#ffb050', 0.6);
}

export interface Litter {
  /** Crumpled paper, sheets that stick out of the walls, letters, jars, things hung up: each so many in 100 units. */
  balls?: number;
  sheets?: number;
  letters?: number;
  jars?: number;
  books?: number;
  hung?: number;
  biscuits?: number;
}

/** Everything that nobody has put away. It lies along the walls and never in the way. */
export function litter(site: Site, { from, to }: Span, { balls = 0, sheets = 0, letters = 0, jars = 0, books = 0, hung = 0, biscuits = 0 }: Litter, seed: string): void {
  const { assets, burrow, quality } = site;
  const rng = new Random(seed);
  const share = Math.min(1, 0.55 + quality.density * 0.45);
  const each = (per: number, act: (s: number, side: number) => void): void => {
    for (let n = Math.round(((to - from) / 100) * per * share); n > 0; n--) act(rng.range(from, to), rng.chance(0.5) ? 1 : -1);
  };
  /** A place on the floor, `k` = 0 beside the way, 1 at the wall. */
  const ground = (s: number, side: number, k: number): readonly [number, number] => {
    const half = Math.min(burrow.size(s).half, 60);
    const x = side * (13.4 + (half * 0.94 - 13.4) * k);
    return [x, burrow.floor(s, x)];
  };
  each(balls, (s, side) => {
    const size = rng.range(0.7, 2.5) * (rng.chance(0.12) ? 1.8 : 1);
    const [x, y] = ground(s, side, Math.sqrt(rng.next()));
    site.put(ballModel(assets, rng.int(0, 1)), s, site.place(s, x, y + size * 0.72, rng.range(0, 6), size, rng.range(0, 3)), { variant: post() });
  });
  each(sheets, (s, side) => {
    const { p, n } = burrow.face(s, burrow.angle(s, rng.range(-6, burrow.size(s).top * 0.8), side));
    // It leans out of the wall and hangs a little.
    const up = n.clone().multiplyScalar(0.8).addScaledVector(UP, rng.range(0.1, 0.9)).normalize();
    p.addScaledVector(n, -0.9);
    site.put(pageModel(assets, rng.int(0, 3)), s, transformAlong(p.x, p.y, p.z, up, rng.range(-0.8, 0.8) - site.path.heading(s) + (side > 0 ? -0.9 : 0.9), rng.range(0.6, 1.15)), { variant: PAGE });
  });
  each(letters, (s, side) => {
    if (rng.chance(0.5)) {
      const [x, y] = ground(s, side, rng.next());
      site.put('den_letter', s, site.place(s, x, y + 0.3, rng.range(0, 6), rng.range(0.7, 1.2), -Math.PI / 2 + rng.range(-0.2, 0.2), rng.range(-0.2, 0.2)), { small: true });
    } else {
      const { p, n } = burrow.face(s, burrow.angle(s, rng.range(-6, burrow.size(s).top * 0.6), side));
      const m = new THREE.Matrix4().lookAt(n, new THREE.Vector3(), UP);
      site.put('den_letter', s, new THREE.Matrix4().makeTranslation(p.addScaledVector(n, 0.4)).multiply(m).multiply(transform(0, 0, 0, rng.range(-0.3, 0.3), rng.range(0.7, 1.2), 0, rng.range(-0.5, 0.5))), { small: true });
    }
  });
  each(jars, (s, side) => {
    const [x, y] = ground(s, side, rng.range(0.15, 0.95));
    const size = rng.range(0.8, 1.35);
    const fallen = rng.chance(0.24);
    site.put(jarModel(assets, rng.int(0, JARS - 1)), s, site.place(s, x, y + (fallen ? 1.7 * size : 0), rng.range(0, 6), size, 0, fallen ? 1.5 : rng.range(-0.1, 0.1)), { variant: JAR });
    if (rng.chance(0.4)) site.halo(site.spot(s, x, y + 2 * size), 5 * size, '#c8842c', 0.42);
  });
  each(books, (s, side) => {
    const [x, y] = ground(s, side, rng.range(0.1, 0.95));
    if (rng.chance(0.3)) site.put('den_open', s, site.place(s, x, y, rng.range(0, 6), rng.range(0.8, 1.2)), { small: true });
    else {
      let h = y;
      for (let n = rng.int(1, 4); n > 0; n--) {
        const size = rng.range(0.75, 1.15);
        site.put('den_book', s, site.place(s, x + rng.range(-0.6, 0.6), h, rng.range(0, 6), size), { small: true, tint: rng.pick(RAGS) });
        h += 1.7 * size;
      }
    }
  });
  each(hung, (s, side) => {
    const { top } = burrow.size(s);
    const x = side * rng.range(12.8, Math.min(burrow.size(s).half * 0.8, 40));
    const y = rng.range(4.5, 11);
    site.put(hamModel(assets, rng.int(0, HAMS - 1)), s, site.place(s, x, y, rng.range(-0.6, 0.6), rng.range(0.55, 0.85)), { small: true });
    site.put(stringModel(assets), s, site.place(s, x, y, 0, [1, top + 4 - y, 1]));
  });
  each(biscuits, (s, side) => {
    const [x, y] = ground(s, side, rng.next());
    site.put(biscuitModel(assets, rng.int(0, HAMS - 1)), s, site.place(s, x, y + 0.2, rng.range(0, 6), rng.range(0.6, 1.1), -Math.PI / 2 + rng.range(-0.15, 0.15)), { small: true });
  });
}

/** A board with two struts that sticks in a wall behind it (-Z); its upper side is y = 0. */
const ledgeModel = (assets: Assets): string =>
  forge(assets, 'den_ledge', (bench) => {
    const wood = bench('wood');
    block(wood, 0, -0.5, -1.6, 5.4, 0.5, 7.4, TIMBER[0] as Tone, 0.1);
    for (const x of [-1.8, 1.8]) wood.beam([x, -0.5, 1.4], [x, -4.4, -4.4], 0.5, 0.5, TIMBER[2] as Tone, 0.05);
  });

/** A jar on a board in the wall, `y` above the way. Returns where its lid is. */
export function jarOnWall(site: Site, s: number, y: number, side: number, kind: number, size: number): THREE.Vector3 {
  const { assets, burrow } = site;
  const { p, n } = burrow.face(s, burrow.angle(s, y, side));
  const turn = Math.atan2(n.x, n.z);
  const out = new THREE.Vector3(n.x, 0, n.z).normalize();
  p.addScaledVector(out, 1.5 * size);
  site.put(ledgeModel(assets), s, transform(p.x, p.y, p.z, turn, size * 0.86));
  site.put(jarModel(assets, kind), s, transform(p.x, p.y, p.z, turn + 0.4 * Math.sin(s), size), { variant: JAR });
  return p.add(new THREE.Vector3(0, 5 * size, 0));
}

/** Twine, one unit from the origin upwards. */
export const stringModel = (assets: Assets): string =>
  forge(assets, 'den_string', (bench) => bench('cloth').tube([[0, 0, 0], [0, 1, 0]], 0.13, 5, new THREE.Color('#e8d2a0'), { caps: false }));

// ------------------------------------------------------------------------------------ conveyors

/** A belt that runs along the way, `x` beside it and `y` above it. Its ribs run forwards. */
export function conveyor(site: Site, from: number, to: number, x: number, y: number, wide: number): void {
  const f = emptyFrame();
  const { path } = site;
  const material = surface('skin', beltRubber());
  const step = 6;
  for (let s0 = from; s0 < to; s0 += 60) {
    const s1 = Math.min(to, s0 + 60);
    const root = made((bench: Bench) => {
      const steel = bench('metal');
      const gold = bench('gold');
      const n = Math.ceil((s1 - s0) / step);
      const at = (k: number, dx: number, dy: number): Point => {
        path.frame(s0 + ((s1 - s0) * k) / n, f);
        return [f.px + f.rx * (x + dx), f.py + y + dy, f.pz + f.rz * (x + dx)];
      };
      for (let k = 0; k < n; k++) {
        for (const e of [-1, 1]) {
          const w = (e * wide) / 2;
          // Rails: from above and from the side of the way.
          const inside = Math.sign(x) * e < 0;
          steel.quad([at(k, w + 0.3, 0.3), at(k + 1, w + 0.3, 0.3), at(k + 1, w - 0.3, 0.3), at(k, w - 0.3, 0.3)], STEEL[1] as Tone, 1);
          if (!inside) continue;
          const d = -Math.sign(x) * 0.32;
          const face: [Point, Point, Point, Point] = [at(k, w + d, -1.1), at(k + 1, w + d, -1.1), at(k + 1, w + d, 0.3), at(k, w + d, 0.3)];
          steel.quad(x < 0 ? [face[1], face[0], face[3], face[2]] : face, tones('#8a3040')[0] as Tone, 0.95);
          const [g0, g1] = [at(k, w + d * 1.12, -0.4), at(k + 1, w + d * 1.12, -0.4)];
          gold.tube([g0, g1], 0.16, 5, BRASS[1] as Tone, { caps: false });
        }
        if (k % 2 === 0) {
          const foot = at(k, 0, 0);
          steel.beam([foot[0], foot[1] - 0.6, foot[2]], [foot[0], foot[1] - 9, foot[2]], 0.6, 0.6, STEEL[0] as Tone, 0.08);
        }
      }
    });
    const n = Math.ceil((s1 - s0) / step);
    const [position, normal, uv, color, index]: number[][] = [[], [], [], [], []] as unknown as number[][];
    for (let k = 0; k <= n; k++) {
      const s = s0 + ((s1 - s0) * k) / n;
      path.frame(s, f);
      for (const e of [-1, 1]) {
        const dx = x + (e * wide) / 2;
        (position as number[]).push(f.px + f.rx * dx, f.py + y + 0.12, f.pz + f.rz * dx);
        (normal as number[]).push(0, 1, 0);
        (uv as number[]).push(s, e);
        (color as number[]).push(0.09, 0.035, 0.06);
      }
      if (k < n) (index as number[]).push(k * 2, k * 2 + 1, k * 2 + 3, k * 2, k * 2 + 3, k * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position as number[], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal as number[], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv as number[], 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color as number[], 3));
    g.setIndex(index as number[]);
    const belt = new THREE.Mesh(g, material);
    belt.userData.own = true;
    root.add(belt);
    site.stand(root, (s0 + s1) / 2, (s1 - s0) / 2);
  }
}

