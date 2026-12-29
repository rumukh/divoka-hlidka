import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Assets } from '../../assets';
import { type Mesher, type Point, type Tone, tones } from '../../mesher';
import { Bench, BRASS, CREAM, forged, IRON, NAVY, pane, pillow, PLANK, RED, rod, WHITE } from './station-kit';

/** The old station house: walls of sandstone with tall arches, warm windows, slate roofs, and the wooden roof over the platform. */

export const SAND = tones('#c2a78c', '#a98f78', '#d8c2a4');
export const SLATE = tones('#4a567f', '#3d4870', '#5a6894');
const LEAD = tones('#54618c', '#6a78a6');
const TIMBER = tones('#7a4c30', '#8f5d3a', '#643c26');
const WARM = tones('#ffb44e', '#ffd07e', '#f79a34');
const GREEN = tones('#2f5d50', '#24493f');
const INK = new THREE.Color('#1c1a24');

/** Width of one bay of the house. */
export const BAY = 9.6;

export interface ArchOptions {
  x: number;
  /** Half width, height of the sill and where the round part begins. */
  half: number;
  sill: number;
  spring: number;
}

/** A wall with one arched opening, as a sheet at depth `z` that looks to +Z. `deep`: how thick it is in the opening. */
export function archedWall(b: Bench, stuff: string, [x0, x1]: readonly [number, number], [y0, y1]: readonly [number, number], o: ArchOptions, z: number, deep: number, tone: Tone, trim: Tone | null = SAND[2] as Tone): void {
  const m = b.of(stuff);
  const { x, half, sill, spring } = o;
  const wall = (a: Point, c: Point, d: Point, e: Point, light = 1): void => m.quad([a, c, d, e], tone, light, [a[0], -a[1]]);
  wall([x0, y0, z], [x - half, y0, z], [x - half, y1, z], [x0, y1, z]);
  wall([x + half, y0, z], [x1, y0, z], [x1, y1, z], [x + half, y1, z]);
  if (sill > y0) wall([x - half, y0, z], [x + half, y0, z], [x + half, sill, z], [x - half, sill, z]);
  const n = 12;
  for (let i = 0; i < n; i++) {
    const [a, c] = [Math.PI * (1 - i / n), Math.PI * (1 - (i + 1) / n)];
    const p: Point = [x + Math.cos(a) * half, spring + Math.sin(a) * half, z];
    const q: Point = [x + Math.cos(c) * half, spring + Math.sin(c) * half, z];
    wall(p, q, [q[0], y1, z], [p[0], y1, z]);
    m.quad([[p[0], p[1], z - deep], [q[0], q[1], z - deep], q, p], tone, 0.62);
    if (!trim) continue;
    const mid = (a + c) / 2;
    const key = i === n / 2 - 1 || i === n / 2;
    pillow(b.of('stone'), [x + Math.cos(mid) * (half + 0.3), spring + Math.sin(mid) * (half + 0.3), z + 0.06], [key ? 1 : 0.72, (half * Math.PI) / n + 0.14, 0.42], 0.06, key ? trim : (SAND[(i % 2) * 2] as Tone), { roll: mid, fine: 1 });
  }
  m.quad([[x - half, sill, z], [x - half, sill, z - deep], [x - half, spring, z - deep], [x - half, spring, z]], tone, 0.7);
  m.quad([[x + half, sill, z - deep], [x + half, sill, z], [x + half, spring, z], [x + half, spring, z - deep]], tone, 0.7);
}

/** An arched window with bars and light behind it. `look`: how bright, and whether something stands behind the panes. */
export function archedWindow(b: Bench, o: ArchOptions, z: number, frame: Tone, random: Random, { light = 1, bars = [3, 3] as readonly [number, number], life = true, tone = WARM[0] as Tone } = {}): void {
  const { x, half, sill, spring } = o;
  const glass = b.of('window');
  const m = b.of('wood');
  const high = spring - sill;
  const low = pane(tone, light);
  const up = pane(tone === WARM[0] ? (WARM[1] as Tone) : tone, light * (tone === WARM[0] ? 0.95 : 0.72));
  const sheet = (a: Point, c: Point, d: Point, e: Point, t: Tone): void => glass.quad([a, c, d, e], t);
  sheet([x - half, sill, z], [x + half, sill, z], [x + half, sill + high * 0.5, z], [x - half, sill + high * 0.5, z], low);
  sheet([x - half, sill + high * 0.5, z], [x + half, sill + high * 0.5, z], [x + half, spring, z], [x - half, spring, z], up);
  const n = 12;
  const first = glass.vertex(x, spring, z, 0, 0, 1, 0, 0, up);
  for (let i = 0; i <= n; i++) glass.vertex(x + Math.cos((Math.PI * i) / n) * half, spring + Math.sin((Math.PI * i) / n) * half, z, 0, 0, 1, 0, 0, low, 0.92);
  for (let i = 0; i < n; i++) glass.triangle(first, first + 1 + i, first + 2 + i);
  if (life) {
    // Shadows of the people and plants inside.
    const dark = pane(tone, light * 0.34);
    const g = b.of('window');
    const kind = random.int(0, 3);
    const cx = x + random.range(-0.4, 0.4) * half;
    if (kind === 0) {
      g.ball(cx, sill + high * 0.42, z + 0.05, [0.34, 0.4, 0.03], dark, 10, 6);
      g.ball(cx, sill + high * 0.1, z + 0.05, [0.7, high * 0.24, 0.03], dark, 10, 6);
    } else if (kind === 1) {
      for (let i = 0; i < 7; i++) g.ball(cx + Math.sin(i * 2.4) * 0.5, sill + 0.7 + (i % 4) * 0.34, z + 0.05, [0.3, 0.26, 0.03], dark, 7, 5);
      g.quad([[cx - 0.35, sill, z + 0.05], [cx + 0.35, sill, z + 0.05], [cx + 0.45, sill + 0.6, z + 0.05], [cx - 0.45, sill + 0.6, z + 0.05]], dark);
    } else if (kind === 2) {
      g.lathe([cx, spring - 0.3, z + 0.06], [0, 0, 1], [[0, 0.62], [0.02, 0.001]], 16, pane(WHITE, light * 1.1));
      g.quad([[cx - 0.04, spring + 0.3, z + 0.06], [cx + 0.04, spring + 0.3, z + 0.06], [cx + 0.04, spring + half * 0.9, z + 0.06], [cx - 0.04, spring + half * 0.9, z + 0.06]], dark);
    }
  }
  const [cols, rows] = bars;
  for (let i = 0; i <= cols; i++) {
    const at = x - half + (i * half * 2) / cols;
    const top = spring + Math.sqrt(Math.max(0, half * half - (at - x) ** 2)) * (i % cols === 0 ? 0 : 1);
    m.beam([at, sill, z + 0.1], [at, top, z + 0.1], i % cols === 0 ? 0.22 : 0.13, 0.16, frame, 0.03);
  }
  for (let i = 0; i <= rows; i++) m.beam([x - half, sill + (i * high) / rows, z + 0.1], [x + half, sill + (i * high) / rows, z + 0.1], i === rows ? 0.2 : 0.12, 0.15, frame, 0.03);
  const arc = Array.from({ length: 13 }, (_, i): Point => [x + Math.cos((Math.PI * i) / 12) * (half - 0.05), spring + Math.sin((Math.PI * i) / 12) * (half - 0.05), z + 0.1]);
  m.tube(arc, 0.12, 6, frame);
  pillow(b.of('stone'), [x, sill - 0.14, z + 0.3], [half * 2 + 0.7, 0.32, 0.9], 0.08, SAND[2] as Tone, { fine: 1 });
}

/** Little teeth of wood along the edge of a roof, as at all old stations. Hangs from `y` down, between x0 and x1. */
export function valance(m: Mesher, x0: number, x1: number, y: number, z: number, tone: Tone, high = 0.95, wide = 0.56): void {
  const count = Math.round((x1 - x0) / wide);
  const step = (x1 - x0) / count;
  for (let i = 0; i < count; i++) {
    const a = x0 + i * step + 0.02;
    const c = a + step - 0.04;
    const mid = (a + c) / 2;
    const low = y - high * (i % 2 ? 1 : 0.78);
    for (const [front, side] of [[z + 0.06, 1], [z - 0.06, -1]] as const) {
      const corners: readonly Point[] = [[a, y, front], [a, low + 0.3, front], [mid, low, front], [c, low + 0.3, front], [c, y, front]];
      const first = m.size;
      for (const [px, py, pz] of corners) m.vertex(px, py, pz, 0, 0, side, px, -py, tone, 0.8 + (0.25 * (py - low)) / high);
      for (let k = 1; k < 4; k++) {
        if (side > 0) m.triangle(first, first + k, first + k + 1);
        else m.triangle(first, first + k + 1, first + k);
      }
    }
  }
}

/** One bay of the station house. Its front lies in z = 0 and looks to +Z, the ground is at y = 0. */
export function houseBay(assets: Assets, kind: 'window' | 'door' | 'poster', seed: number): string {
  return forged(assets, `st_bay_${kind}${seed}`, (b) => {
    const random = new Random(`bay${kind}${seed}`);
    const half = BAY / 2;
    const o: ArchOptions = { x: 0, half: 2.7, sill: kind === 'window' ? 1.5 : 0, spring: 5.3 };
    if (kind === 'poster') {
      b.of('stone').quad([[-half, -2, 0], [half, -2, 0], [half, 9.8, 0], [-half, 9.8, 0]], SAND[0] as Tone);
      poster(b, [-2, 4.4, 0.08], 3, 4.4, seed);
      poster(b, [2, 4.4, 0.08], 3, 4.4, seed + 1);
    } else {
      archedWall(b, 'stone', [-half, half], [-2, 9.8], o, 0, 0.7, SAND[0] as Tone);
      archedWindow(b, kind === 'door' ? { ...o, sill: 5 } : o, -0.6, kind === 'door' ? (GREEN[0] as Tone) : (CREAM[1] as Tone), random, { bars: kind === 'door' ? [4, 1] : [4, 3] });
      if (kind === 'door') door(b, o, random);
    }
    // Base, corner stones and mouldings.
    pillow(b.of('stone'), [0, -0.6, 0.14], [BAY + 0.02, 3, 0.5], 0.08, SAND[1] as Tone, { fine: 1 });
    if (kind !== 'poster') b.of('wood').quad([[-2.7, -0.5, 0.45], [2.7, -0.5, 0.45], [2.7, 0.02, 0.45], [-2.7, 0.02, 0.45]], INK);
    for (const side of [-1, 1]) for (let y = 1.4; y < 9; y += 1.15) pillow(b.of('stone'), [side * (half - 0.45), y, 0.1], [y % 2.3 < 1.15 ? 1 : 0.76, 1.08, 0.42], 0.08, SAND[(Math.round(y * 3) % 2) * 2] as Tone, { fine: 1 });
    pillow(b.of('stone'), [0, 9.9, 0.24], [BAY + 0.02, 0.5, 0.9], 0.12, SAND[2] as Tone, { fine: 1 });
    // Upper storey.
    for (const x of [-2.3, 2.3]) {
      const up: ArchOptions = { x, half: 1.05, sill: 11.5, spring: 13.6 };
      archedWall(b, 'stone', [x < 0 ? -half : 0, x < 0 ? 0 : half], [10, 16.4], up, -0.05, 0.5, SAND[0] as Tone);
      const lit = random.next() < 0.6;
      archedWindow(b, up, -0.45, CREAM[1] as Tone, random, lit ? { bars: [2, 2], light: 0.9 } : { bars: [2, 2], light: 0.12, life: false, tone: NAVY[2] as Tone });
    }
    pillow(b.of('stone'), [0, 16.4, 0.4], [BAY + 0.02, 0.6, 1.2], 0.14, SAND[2] as Tone, { fine: 1 });
    for (let x = -half + 0.6; x < half; x += 1.2) pillow(b.of('stone'), [x, 15.9, 0.3], [0.42, 0.6, 0.8], 0.08, SAND[1] as Tone, { fine: 1 });
    // The slate roof with a gutter.
    slates(b, [-half, half], [16.7, 1.3], [25, -8.6]);
    b.of('metal').tube([[-half, 16.66, 1.36], [half, 16.66, 1.36]], 0.22, 8, LEAD[0] as Tone);
    if (seed % 3 === 0 && kind === 'window') dormer(b, random);
  });
}

/** A roof surface from its lower edge [y, z] to the ridge. Both sides of it. */
export function slates(b: Bench, [x0, x1]: readonly [number, number], [y0, z0]: readonly [number, number], [y1, z1]: readonly [number, number]): void {
  const m = b.of('roof');
  m.quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]], SLATE[0] as Tone, [0.9, 0.9, 1.1, 1.1], [x0, 0]);
  const back = z1 * 2 - z0;
  m.quad([[x1, y0, back], [x0, y0, back], [x0, y1, z1], [x1, y1, z1]], SLATE[0] as Tone, [0.8, 0.8, 1, 1], [x0, 0]);
  b.of('metal').tube([[x0, y1 + 0.05, z1], [x1, y1 + 0.05, z1]], 0.26, 8, LEAD[1] as Tone);
}

function dormer(b: Bench, random: Random): void {
  const [y, z] = [18.6, -0.6];
  pillow(b.of('stone'), [0, y + 1.1, z - 1.6], [2.9, 3.6, 3.6], 0.1, SAND[2] as Tone, { fine: 1 });
  archedWindow(b, { x: 0, half: 0.85, sill: y + 0.2, spring: y + 1.5 }, z + 0.24, CREAM[0] as Tone, random, { bars: [2, 1], light: 1, life: false });
  for (const side of [-1, 1]) b.of('roof').quad(side < 0 ? [[-2, y + 2.6, z + 0.9], [0, y + 4.4, z + 0.9], [0, y + 4.4, z - 4.6], [-2, y + 2.6, z - 4.6]] : [[0, y + 4.4, z + 0.9], [2, y + 2.6, z + 0.9], [2, y + 2.6, z - 4.6], [0, y + 4.4, z - 4.6]], SLATE[2] as Tone);
  const first = b.of('stone').size;
  for (const [x, up] of [[-1.7, 2.8], [1.7, 2.8], [0, 4.3]] as const) b.of('stone').vertex(x, y + up, z + 0.5, 0, 0, 1, x, -up, SAND[2] as Tone);
  b.of('stone').triangle(first, first + 1, first + 2);
}

/** A double door with panes and brass handles. */
function door(b: Bench, { x, half, spring }: ArchOptions, random: Random): void {
  const m = b.of('wood');
  const z = -0.45;
  const top = spring - 0.4;
  for (const side of [-1, 1]) {
    const mid = x + (side * half) / 2;
    pillow(m, [mid, top / 2, z], [half - 0.06, top, 0.24], 0.06, GREEN[0] as Tone, { fine: 1 });
    pillow(m, [mid, 1, z + 0.12], [half - 0.7, 1.4, 0.14], 0.08, GREEN[1] as Tone, { fine: 1 });
    b.of('window').quad([[mid - half * 0.34, 2.1, z + 0.15], [mid + half * 0.34, 2.1, z + 0.15], [mid + half * 0.34, top - 0.5, z + 0.15], [mid - half * 0.34, top - 0.5, z + 0.15]], WARM[1] as Tone, [0.8, 0.8, 1, 1]);
    for (const k of [0.33, 0.66]) m.beam([mid - half * 0.34, 2.1 + (top - 2.6) * k, z + 0.17], [mid + half * 0.34, 2.1 + (top - 2.6) * k, z + 0.17], 0.09, 0.08, GREEN[0] as Tone, 0.02);
    b.of('gold').tube([[x + side * 0.24, 1.9, z + 0.3], [x + side * 0.24, 2.7, z + 0.3]], 0.07, 7, BRASS[1] as Tone);
  }
  m.beam([x - half, spring - 0.2, z], [x + half, spring - 0.2, z], 0.42, 0.4, GREEN[1] as Tone, 0.05);
  // Lanterns on both sides.
  for (const side of [-1, 1]) {
    const at = x + side * (half + 1.15);
    b.of('metal').tube([[at, 5.9, 0.2], [at, 6.2, 0.8], [at, 5.9, 1.1]], 0.07, 6, IRON[1] as Tone);
    b.of('glow').lathe([at, 4.7, 1.1], [0, 1, 0], [[0, 0.24], [0.9, 0.38]], 6, WARM[1] as Tone);
    b.of('metal').lathe([at, 5.6, 1.1], [0, 1, 0], [[-0.02, 0.5], [0.3, 0.2], [0.4, 0.06]], 6, IRON[1] as Tone);
    b.of('metal').lathe([at, 4.6, 1.1], [0, 1, 0], [[0, 0.1], [0.1, 0.28]], 6, IRON[1] as Tone);
  }
  if (random.next() < 0.5) pillow(b.of('wood'), [x, 0.05, 1.2], [half * 1.6, 0.12, 1.5], 0.05, new THREE.Color('#8a3a34'), { fine: 1 });
}

const SEA = tones('#3f8fc4', '#7fc4d8', '#f6dca0', '#f0a84a', '#e8644a', '#4f8f5a', '#2f5d86', '#f4efe4', '#7a4a8c');

/** A picture poster in a frame of wood: far countries, mountains, a balloon, a steam ship. Nobody needs letters to want to go there. */
export function poster(b: Bench, [x, y, z]: Point, wide: number, tall: number, kind: number): void {
  const m = b.of('cloth');
  const [w, h] = [wide / 2, tall / 2];
  const flat = (points: readonly (readonly [number, number])[], tone: Tone, up: number, light = 1): void => {
    const first = m.size;
    for (const [px, py] of points) m.vertex(x + px * w, y + py * h, z + up, 0, 0, 1, px, -py, tone, light);
    for (let i = 1; i < points.length - 1; i++) m.triangle(first, first + i, first + i + 1);
  };
  const round = (cx: number, cy: number, r: number, tone: Tone, up: number): void => flat(Array.from({ length: 16 }, (_, i) => [cx + Math.cos((i / 16) * 6.283) * r, cy + (Math.sin((i / 16) * 6.283) * r * w) / h] as const), tone, up);
  pillow(b.of('wood'), [x, y, z - 0.03], [wide + 0.42, tall + 0.42, 0.18], 0.06, TIMBER[0] as Tone, { fine: 1 });
  const [sky, low] = [[SEA[1], SEA[2]], [SEA[3], SEA[4]], [SEA[0], SEA[1]], [SEA[2], SEA[3]], [SEA[6], SEA[8]]][kind % 5] as [Tone, Tone];
  flat([[-1, 0], [1, 0], [1, 1], [-1, 1]], sky, 0.08);
  flat([[-1, -1], [1, -1], [1, 0], [-1, 0]], low, 0.08);
  switch (kind % 5) {
    case 0:
      // Mountains with snow, and a little train.
      round(0.45, 0.6, 0.24, SEA[2] as Tone, 0.09);
      flat([[-1, -0.3], [0.1, -0.3], [-0.42, 0.62]], SEA[6] as Tone, 0.1);
      flat([[-0.62, 0.28], [-0.2, 0.25], [-0.42, 0.62]], WHITE, 0.11);
      flat([[-0.2, -0.3], [1, -0.3], [0.42, 0.35]], SEA[0] as Tone, 0.105);
      flat([[-1, -1], [1, -1], [1, -0.25], [-1, -0.35]], SEA[5] as Tone, 0.12);
      for (let i = 0; i < 3; i++) flat([[-0.75 + i * 0.46, -0.72], [-0.36 + i * 0.46, -0.72], [-0.36 + i * 0.46, -0.52], [-0.75 + i * 0.46, -0.52]], i === 2 ? RED : (NAVY[2] as Tone), 0.13);
      for (let i = 0; i < 6; i++) round(-0.62 + i * 0.23, -0.75, 0.06, INK, 0.14);
      break;
    case 1:
      // A ship at sunset.
      round(0, 0.02, 0.4, SEA[2] as Tone, 0.09);
      flat([[-1, -1], [1, -1], [1, 0], [-1, 0]], SEA[6] as Tone, 0.1);
      flat([[-0.55, -0.45], [0.5, -0.45], [0.72, -0.18], [-0.7, -0.18]], WHITE, 0.12);
      flat([[-0.2, -0.18], [0.15, -0.18], [0.12, 0.22], [-0.17, 0.22]], RED, 0.11);
      for (let i = 0; i < 4; i++) round(-0.4 + i * 0.26, -0.31, 0.05, NAVY[0] as Tone, 0.13);
      break;
    case 2:
      // A balloon over a lake.
      flat([[-1, -0.42], [1, -0.3], [1, 0.05], [0.4, 0.2], [-0.1, -0.05], [-0.6, 0.16], [-1, 0]], SEA[5] as Tone, 0.09);
      round(0.1, 0.48, 0.44, RED, 0.1);
      flat([[-0.05, 0.2], [0.25, 0.2], [0.25, 0.78], [-0.05, 0.78]], SEA[2] as Tone, 0.11);
      flat([[0.0, -0.06], [0.2, -0.06], [0.2, 0.04], [0.0, 0.04]], TIMBER[1] as Tone, 0.11);
      break;
    case 3:
      // A giant biscuit: the bakery at platform one.
      round(0, 0.1, 0.72, SEA[3] as Tone, 0.09);
      for (let i = 0; i < 9; i++) round(Math.cos(i * 2.4) * (0.2 + 0.05 * i), 0.1 + Math.sin(i * 2.4) * (0.12 + 0.035 * i), 0.07, TIMBER[2] as Tone, 0.1);
      break;
    default:
      // Night train below the moon.
      round(0.42, 0.55, 0.26, SEA[2] as Tone, 0.09);
      flat([[-1, -0.62], [1, -0.62], [1, -0.55], [-1, -0.55]], SEA[7] as Tone, 0.1);
      flat([[-0.8, -0.55], [0.85, -0.55], [0.85, -0.1], [-0.8, -0.1]], NAVY[0] as Tone, 0.11);
      for (let i = 0; i < 5; i++) flat([[-0.7 + i * 0.32, -0.4], [-0.5 + i * 0.32, -0.4], [-0.5 + i * 0.32, -0.2], [-0.7 + i * 0.32, -0.2]], SEA[2] as Tone, 0.12);
      break;
  }
}

/** One bay of the wooden roof over the platform. It is fixed to the wall at z = 0 and stands on a pillar in z = 6.2. */
export function awning(assets: Assets): string {
  return forged(assets, 'st_awning', (b) => {
    const half = BAY / 2;
    const m = b.of('wood');
    pillar(b, 0, 6.2, 8.1);
    // Beams and braces.
    m.beam([0, 9.2, 0], [0, 8.45, 7.2], 0.5, 0.42, TIMBER[0] as Tone, 0.06);
    m.beam([-half, 8.35, 6.2], [half, 8.35, 6.2], 0.46, 0.5, TIMBER[0] as Tone, 0.06);
    const bow = (from: Point, by: Point, to: Point): void => m.tube([0, 1, 2, 3, 4, 5, 6].map((i): Point => {
      const t = i / 6;
      const k = (a: number, c: number, d: number): number => (1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * d;
      return [k(from[0], by[0], to[0]), k(from[1], by[1], to[1]), k(from[2], by[2], to[2])];
    }), 0.2, 7, TIMBER[1] as Tone);
    for (const side of [-1, 1]) bow([0, 5.2, 6.2], [side * 0.3, 7.6, 6.2], [side * 3.4, 8.2, 6.2]);
    bow([0, 5.2, 6.2], [0, 7.8, 5.9], [0, 8.6, 2.9]);
    bow([0, 5.6, 0.3], [0, 7.8, 0.5], [0, 8.9, 2.4]);
    // Boards below, slate above.
    for (let i = 0; i < 9; i++) {
      const [x0, x1] = [-half + (i * BAY) / 9 + 0.02, -half + ((i + 1) * BAY) / 9 - 0.02];
      m.quad([[x0, 8.62, 7.4], [x0, 9.5, 0], [x1, 9.5, 0], [x1, 8.62, 7.4]], PLANK[i % 4] as Tone, 0.8, [i * 1.7, 0]);
    }
    b.of('roof').quad([[-half, 8.82, 7.5], [half, 8.82, 7.5], [half, 9.8, 0], [-half, 9.8, 0]], SLATE[0] as Tone, 1.05);
    valance(m, -half, half, 8.86, 7.5, TIMBER[1] as Tone);
    b.of('metal').tube([[-half, 8.86, 7.66], [half, 8.86, 7.66]], 0.17, 7, LEAD[0] as Tone);
  });
}

/** A pillar of cast iron on a stone foot. */
export function pillar(b: Bench, x: number, z: number, tall: number, tone: Tone = IRON[1] as Tone, r = 0.32): void {
  pillow(b.of('stone'), [x, 0.35, z], [r * 4.4, 1.1, r * 4.4], 0.12, SAND[1] as Tone, { fine: 1 });
  b.of('metal').lathe([x, 0.9, z], [0, 1, 0], [[0, r * 1.6], [0.3, r * 1.5], [0.42, r], [tall - 2.1, r * 0.82], [tall - 2.05, r * 1.25], [tall - 1.85, r * 1.25], [tall - 1.8, r * 0.9], [tall - 1.3, r * 1.1], [tall - 1.05, r * 1.9], [tall - 0.9, r * 1.9]], 14, tone);
}

/** A gable that stands out of the front of the house, with a big clock: the entrance. 15 units wide. */
export function gable(assets: Assets): { model: string; clock: Point } {
  const model = forged(assets, 'st_gable', (b) => {
    const random = new Random('gable');
    const half = 7.5;
    const o: ArchOptions = { x: 0, half: 3.5, sill: 0, spring: 5.6 };
    archedWall(b, 'stone', [-half, half], [-2, 12], o, 1.8, 1.4, SAND[0] as Tone);
    archedWindow(b, { ...o, sill: 5.4 }, 0.6, GREEN[0] as Tone, random, { bars: [6, 1], life: false });
    door(b, { ...o, spring: 5.6 }, random);
    for (const side of [-1, 1]) b.of('stone').quad(side < 0 ? [[-half, -2, -3], [-half, -2, 1.8], [-half, 21, 1.8], [-half, 21, -3]] : [[half, -2, 1.8], [half, -2, -3], [half, 21, -3], [half, 21, 1.8]], SAND[1] as Tone);
    // The upper part with its steps.
    const m = b.of('stone');
    m.quad([[-half, 12, 1.8], [half, 12, 1.8], [half, 21, 1.8], [-half, 21, 1.8]], SAND[0] as Tone);
    for (const [w, y0, y1] of [[5.7, 21, 23.4], [3.9, 23.4, 25.8], [2.1, 25.8, 28]] as const) {
      m.quad([[-w, y0, 1.8], [w, y0, 1.8], [w, y1, 1.8], [-w, y1, 1.8]], SAND[0] as Tone);
      for (const side of [-1, 1]) pillow(m, [side * (w - 0.9), y1 + 0.15, 1.3], [2.1, 0.5, 1.9], 0.12, SAND[2] as Tone, { fine: 1 });
    }
    pillow(m, [0, 28.6, 1.3], [1.3, 1.6, 1.3], 0.3, SAND[2] as Tone, { fine: 2 });
    for (const side of [-1, 1]) pillow(m, [side * (half - 0.9), 21.2, 1.3], [2.1, 0.5, 1.9], 0.12, SAND[2] as Tone, { fine: 1 });
    pillow(m, [0, 11.9, 2], [15.4, 0.6, 1.2], 0.14, SAND[2] as Tone, { fine: 1 });
    for (const side of [-1, 1]) for (let y = -0.4; y < 20; y += 1.5) pillow(m, [side * (half - 0.6), y, 1.95], [y % 3 < 1.5 ? 1.5 : 1.1, 1.4, 0.5], 0.1, SAND[(Math.round(y) % 2) * 2] as Tone, { fine: 1 });
    clockFace(b, [0, 17, 2], 3.1);
    b.of('roof').quad([[-half - 0.4, 20, -1], [-half - 0.4, 20, -9], [0, 28.4, -9], [0, 28.4, -1]], SLATE[0] as Tone);
    b.of('roof').quad([[half + 0.4, 20, -9], [half + 0.4, 20, -1], [0, 28.4, -1], [0, 28.4, -9]], SLATE[0] as Tone);
  });
  return { model, clock: [0, 17, 2.4] };
}

/** A round clock with a dial that is lit from inside; it looks to +Z. Its hands show the time in hours. */
export function clockFace(b: Bench, [x, y, z]: Point, r: number, time = 7.62): void {
  const m = b.of('metal');
  m.lathe([x, y, z], [0, 0, 1], [[-0.05, r * 1.16], [0.25, r * 1.18], [0.42, r * 1.1], [0.42, r], [0.1, r * 0.98]], 34, NAVY[3] as Tone);
  b.of('gold').lathe([x, y, z + 0.4], [0, 0, 1], [[0, r * 1.06], [0.07, r * 1.03], [0, r * 0.99]], 34, BRASS[1] as Tone);
  const face = b.of('window');
  const first = face.vertex(x, y, z + 0.16, 0, 0, 1, 0, 0, pane(WHITE, 0.86));
  for (let i = 0; i <= 34; i++) face.vertex(x + Math.cos((i / 34) * 6.2832) * r, y + Math.sin((i / 34) * 6.2832) * r, z + 0.16, 0, 0, 1, 0, 0, pane(WARM[1] as Tone, 0.6));
  for (let i = 0; i < 34; i++) face.triangle(first, first + 1 + i, first + 2 + i);
  const ink = b.of('claw');
  const bar = (angle: number, from: number, to: number, wide: number, up: number): void => {
    const [s, c] = [Math.sin(angle), Math.cos(angle)];
    ink.beam([x + s * from, y + c * from, z + up], [x + s * to, y + c * to, z + up], wide, 0.05, INK, 0.01);
  };
  for (let i = 0; i < 12; i++) bar((i / 12) * Math.PI * 2, r * 0.76, r * 0.92, r * (i % 3 === 0 ? 0.085 : 0.045), 0.2);
  bar((time / 12) * Math.PI * 2, -r * 0.14, r * 0.52, r * 0.09, 0.26);
  bar((time % 1) * Math.PI * 2, -r * 0.18, r * 0.82, r * 0.062, 0.32);
  b.of('gold').lathe([x, y, z + 0.24], [0, 0, 1], [[0, r * 0.09], [0.16, r * 0.08], [0.18, 0.001]], 12, BRASS[1] as Tone);
}

/** A bench of iron and wood; it looks to +Z. */
export const bench = (assets: Assets): string =>
  forged(assets, 'st_bench', (b) => {
    for (const x of [-2.1, 2.1]) {
      b.of('metal').tube([[x, 0, 0.75], [x, 0.9, 0.7], [x, 1.0, -0.4], [x, 1.9, -0.72], [x, 2.7, -0.9]], 0.11, 7, IRON[1] as Tone);
      b.of('metal').tube([[x, 0, -0.9], [x, 1, -0.35]], 0.1, 7, IRON[1] as Tone);
      b.of('metal').tube([[x, 1, 0.65], [x, 1.7, 0.7], [x, 1.75, -0.5]], 0.08, 7, IRON[1] as Tone);
    }
    for (let i = 0; i < 3; i++) pillow(b.of('wood'), [0, 1.08, 0.5 - i * 0.4], [5, 0.14, 0.34], 0.05, TIMBER[i] as Tone, { fine: 1 });
    for (let i = 0; i < 3; i++) pillow(b.of('wood'), [0, 1.62 + i * 0.42, -0.62 - i * 0.11], [5, 0.34, 0.12], 0.05, TIMBER[(i + 1) % 3] as Tone, { fine: 1, tilt: -0.25 });
  });

/** A tall chimney of the house. */
export const stack = (assets: Assets): string =>
  forged(assets, 'st_stack', (b) => {
    pillow(b.of('brick'), [0, 3, 0], [2.3, 6.6, 1.8], 0.08, new THREE.Color('#a86a58'), { fine: 1 });
    pillow(b.of('stone'), [0, 6.3, 0], [2.8, 0.5, 2.3], 0.1, SAND[2] as Tone, { fine: 1 });
    for (const x of [-0.6, 0.6]) b.of('plaster').lathe([x, 6.5, 0], [0, 1, 0], [[0, 0.36], [1.2, 0.3], [1.25, 0.38], [1.4, 0.38], [1.4, 0.2]], 10, new THREE.Color('#b8694a'));
  });

/** A banner of cloth in a frame over the platform: a picture that says what is here, without words. */
export function sign(assets: Assets, kind: 'letter' | 'suitcase' | 'cup' | 'arrow'): string {
  return forged(assets, `st_sign_${kind}`, (b) => {
    const m = b.of('metal');
    for (const x of [-1.7, 1.7]) rod(m, [x, 1.4, 0], [x, 2.8, 0], 0.06, IRON[1] as Tone);
    pillow(m, [0, 0, 0], [4.4, 2.9, 0.34], 0.14, NAVY[0] as Tone);
    for (const side of [-1, 1]) {
      const z = side * 0.19;
      const face = b.of('window');
      const quad = (points: readonly (readonly [number, number])[], tone: Tone, up: number): void => {
        const list = side > 0 ? points : [...points].reverse();
        const first = face.size;
        for (const [px, py] of list) face.vertex(px, py, z + side * up, 0, 0, side, px, -py, tone);
        for (let i = 1; i < list.length - 1; i++) face.triangle(first, first + i, first + i + 1);
      };
      quad([[-2, -1.25], [2, -1.25], [2, 1.25], [-2, 1.25]], pane(CREAM[0] as Tone, 0.42), 0);
      const ink = pane(NAVY[1] as Tone, 0.5);
      if (kind === 'letter') {
        quad([[-1.2, -0.75], [1.2, -0.75], [1.2, 0.75], [-1.2, 0.75]], ink, 0.02);
        quad([[-1.05, 0.62], [0, -0.12], [1.05, 0.62]], pane(CREAM[0] as Tone, 0.5), 0.04);
        quad([[-1.05, -0.6], [1.05, -0.6], [0.35, 0.0], [0, -0.26], [-0.35, 0.0]], pane(CREAM[0] as Tone, 0.5), 0.04);
      } else if (kind === 'suitcase') {
        quad([[-1.2, -0.85], [1.2, -0.85], [1.2, 0.45], [-1.2, 0.45]], ink, 0.02);
        quad([[-0.45, 0.45], [0.45, 0.45], [0.45, 0.85], [-0.45, 0.85]], ink, 0.02);
        quad([[-0.25, 0.45], [0.25, 0.45], [0.25, 0.66], [-0.25, 0.66]], pane(CREAM[0] as Tone, 0.42), 0.04);
        for (const x of [-0.7, 0.6]) quad([[x, -0.85], [x + 0.14, -0.85], [x + 0.14, 0.45], [x, 0.45]], pane(CREAM[0] as Tone, 0.42), 0.04);
      } else if (kind === 'cup') {
        quad([[-0.8, 0.3], [-0.6, -0.8], [0.5, -0.8], [0.7, 0.3]], ink, 0.02);
        quad([[0.62, 0.15], [0.62, -0.5], [1.15, -0.3], [1.15, 0.05]], ink, 0.02);
        for (const x of [-0.45, 0, 0.4]) quad([[x, 0.45], [x + 0.12, 0.45], [x + 0.22, 0.95], [x + 0.1, 0.95]], ink, 0.02);
      } else {
        quad([[-1.3, -0.25], [0.3, -0.25], [0.3, 0.25], [-1.3, 0.25]], ink, 0.02);
        quad([[0.25, -0.8], [1.4, 0], [0.25, 0.8]], ink, 0.02);
      }
    }
  });
}
