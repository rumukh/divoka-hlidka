import * as THREE from 'three';

import type { Assets } from '../assets';
import { type Mesher, type Point, type Tone, tones } from '../mesher';
import { type Bench, block, build, circle, CLOTH, disc, emblem, forge, GOLD, IRON, plate, sag, WOOD } from './town-kit';

/** Everything that stands, hangs and turns at the night market. All of it is made here and not loaded. */

const TAU = Math.PI * 2;
/** Paper of lampions. */
export const PAPER = tones('#ff4326', '#ff9420', '#ffc93a', '#ff5595', '#4596ff', '#4fd092', '#c06cff', '#ff6e30');
const CREAM = new THREE.Color('#fff2dc');
const SKIN = tones('#f2c8a0', '#d9a078', '#f7d8b8', '#b98060');
const ROPE = new THREE.Color('#6a4a3a');
const BLACK = new THREE.Color('#2a2238');

const lit = new THREE.Color();
/** Paper with a candle behind it: brighter in the middle and below. */
const candle =
  (tone: Tone, power = 1) =>
  (t: number): Tone =>
    lit.copy(tone).multiplyScalar(power * (0.75 + 1.25 * Math.sin(Math.min(1, t * 1.12) * Math.PI) ** 0.8));

const glowing = (tone: Tone, power: number): Tone => tone.clone().multiplyScalar(power * 1.9);

/** A paper lantern with its middle at a place: 0 round, 1 long, 2 flat. */
export function paper(bench: Bench, x: number, y: number, z: number, r: number, tone: Tone, shape = 0, sides = 12, tassel = true, power = 1.25): void {
  const skin = bench('cap');
  const cloth = bench('cloth');
  const tall = [1, 1.34, 0.74][shape] as number;
  const n = 8;
  const outline = Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const a = 0.2 + (i / n) * (Math.PI - 0.4);
    return [(1 - Math.cos(a)) * r * tall, Math.sin(a) ** (shape === 1 ? 0.6 : 1) * r * (i % 2 ? 0.95 : 1.02)];
  });
  skin.lathe([x, y - r * tall, z], [0, 1, 0], outline, sides, candle(tone, power));
  const cap = r * 0.36;
  for (const side of [-1, 1]) cloth.lathe([x, y + side * r * tall * 0.93, z], [0, side, 0], [[0, cap], [r * 0.12, cap], [r * 0.13, 0.001]], 8, GOLD[2] as Tone);
  if (tassel) cloth.lathe([x, y - r * tall * 1.02, z], [0, -1, 0], [[0, 0.001], [r * 0.08, r * 0.1], [r * 0.5, r * 0.15], [r * 0.52, 0.001]], 6, tone);
}

export function festoonFar(assets: Assets, half: number, kind: number): string {
  return forge(assets, `festoon_far_${Math.round(half * 2)}_${kind}`, (bench) => {
    const count = Math.round(half / 1.15);
    const line = sag([-half, 0, 0], [half, 0, 0], 2.1, count * 2);
    for (let i = 0; i < count; i++) {
      const [x, y] = line[i * 2 + 1] as Point;
      bench('cap').ball(x, y - 0.6, 0, 0.5, glowing(PAPER[(i * 3 + kind * 2) % 8] as Tone, 1.2), 5, 4);
    }
  });
}

/** A stall from far away: a box under a striped roof. */
export function boothFar(assets: Assets, kind: number): string {
  return forge(assets, `booth_far_${kind}`, (bench) => {
    const m = bench('cloth');
    const [a, b] = (AWNING[kind] as readonly [string, string]).map((c) => new THREE.Color(c)) as [Tone, Tone];
    m.board(-2.6, 2.6, [0, 0], [1.6, 1.6], 1.4, 0.3, WOOD[0] as Tone, 0);
    m.board(-2.6, 2.6, [0, 0], [4, 4], -1.2, 0.2, WOOD[2] as Tone, 0);
    for (let i = 0; i < 6; i++) {
      const [x0, x1] = [-3.05 + (6.1 * i) / 6, -3.05 + (6.1 * (i + 1)) / 6];
      m.quad([[x0, 3, 2.1], [x1, 3, 2.1], [x1, 4.75, -1.8], [x0, 4.75, -1.8]], i % 2 ? b : a, [0.86, 0.86, 1, 1]);
    }
    m.board(-1.3, 1.3, [4.7, 4.7], [5.9, 5.9], 0.3, 0.16, kind === FAKE ? BLACK : a, 0);
    bench('cap').ball(0, 2.6, 1.2, [2.2, 0.26, 0.2], kind === FAKE ? (FAKES[0] as Tone) : glowing(PAPER[(kind * 2 + 1) % 8] as Tone, 0.9), 6, 4);
  });
}

/** Somebody from far away. */
export function guestFar(assets: Assets, kind: number): string {
  return forge(assets, `guest_far_${kind}`, (bench) => {
    const m = bench('cloth');
    m.lathe([0, 0, 0], [0, 1, 0], [[0, 0.76], [1.7, 0.42], [2, 0.001]], 6, CLOTH[[2, 0, 4, 5, 6][kind] as number] as Tone);
    m.ball(0, 2.4, 0.04, [0.42, 0.46, 0.42], SKIN[kind % 4] as Tone, 6, 4);
    m.lathe([0, 2.6, 0], [0, 1, 0], [[0, 0.56], [0.5, 0.1], [0.51, 0.001]], 6, [BLACK, CLOTH[1], CLOTH[6], new THREE.Color('#8a4a2a'), GOLD[1]][kind] as Tone);
    bench('cap').ball(0.72, 1.5, 1.02, 0.27, glowing(PAPER[(kind * 3 + 1) % 8] as Tone, 1.2), 5, 4);
  });
}

/** A cord with small lampions from house to house, high above the way. `half`: half its length. */
export function festoon(assets: Assets, half: number, kind: number): string {
  return forge(assets, `festoon_${Math.round(half * 2)}_${kind}`, (bench) => {
    const count = Math.round(half / 1.15);
    const line = sag([-half, 0, 0], [half, 0, 0], 2.1, count * 2);
    bench('cloth').tube(line, 0.05, 4, ROPE);
    for (let i = 0; i < count; i++) {
      const [x, y] = line[i * 2 + 1] as Point;
      const size = 0.42 + ((i * 7 + kind * 3) % 4) * 0.06;
      paper(bench, x, y - size - 0.12, 0, size, PAPER[(i * 3 + kind * 2) % 8] as Tone, (i + kind) % 3, 9, false);
    }
  });
}

/** The garland that gets in the way: large lampions close together. */
export function garland(bench: Bench, half: number, r: number, seed: number): void {
  const cloth = bench('cloth');
  const line = sag([-half, r * 0.98, 0], [half, r * 0.98, 0], 0.16, 20);
  cloth.tube(line, 0.09, 5, ROPE);
  const gap = r * 1.86;
  const count = Math.floor((half * 2) / gap);
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * gap;
    const shape = (i + seed) % 3;
    paper(bench, x, -0.06 * r, 0, r * (shape === 1 ? 0.7 : 0.88), PAPER[(i * 3 + seed) % 8] as Tone, shape, 16, true, 0.74);
    plate(cloth, [[x + gap * 0.3, r * 0.94], [x + gap * 0.5, r * 0.3], [x + gap * 0.7, r * 0.94]], 0.03, 0.04, CLOTH[(i * 5 + seed) % 8] as Tone);
  }
}

// --------------------------------------------------------------------------------- stalls

const AWNING: readonly (readonly [string, string])[] = [['#d8435a', '#fff2dc'], ['#3f74c8', '#fff2dc'], ['#f0a030', '#fff2dc'], ['#3f9a7a', '#fff2dc'], ['#a050c0', '#ffd8ea'], ['#e8608a', '#fff2dc'], ['#3a2a58', '#5a4a80']];
export const BOOTHS = 6;
/** The stall of the mosquitoes. */
export const FAKE = 6;

function pinwheel(m: Mesher, x: number, y: number, z: number, r: number, a: number): void {
  m.tube([[x, y - r * 2.6, z - 0.05], [x, y, z - 0.05]], 0.04, 4, CREAM);
  for (let i = 0; i < 4; i++) {
    const t = a + (i / 4) * TAU;
    const at = (turn: number, far: number): [number, number] => [x + Math.cos(t + turn) * r * far, y + Math.sin(t + turn) * r * far];
    plate(m, [[x, y], at(0, 1), at(0.62, 0.72)], z, 0.02, CLOTH[(i * 2 + Math.round(a * 3)) % 8] as Tone);
  }
}

function heart(m: Mesher, x: number, y: number, z: number, r: number, tone: Tone): void {
  const outline = Array.from({ length: 18 }, (_, i): [number, number] => {
    const a = (i / 18) * TAU;
    return [x + r * 0.065 * -16 * Math.sin(a) ** 3, y + r * 0.065 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))];
  });
  plate(m, outline, z, 0.08, tone);
  m.tube([...outline, outline[0] as [number, number]].map(([px, py]): Point => [x + (px - x) * 0.86, y + (py - y) * 0.86, z + 0.03]), 0.03, 4, CREAM);
}

/** What lies on the counter, what hangs below the roof. The counter ends at y 1.68. */
function goods(bench: Bench, kind: number): void {
  const m = bench('cloth');
  const wood = bench('wood');
  const crate = (x: number, w: number): void => {
    block(wood, x, 1.68, 0.8, w, 0.4, 1, WOOD[0] as Tone, 0.04);
  };
  const heap = (x: number, w: number, r: number, colors: readonly Tone[]): void => {
    crate(x, w);
    for (let i = 0; i < 11; i++) {
      const row = i < 7 ? 0 : 1;
      m.ball(x + (((i * 5) % 7) / 6 - 0.5) * (w - r * 2.2) * (row ? 0.6 : 1), 2.06 + r * 0.6 + row * r * 1.2, 0.72 + ((i * 3) % 4) * 0.12, r, colors[i % colors.length] as Tone, 8, 6);
    }
  };
  switch (kind) {
    case 0:
      for (let i = 0; i < 6; i++) paper(bench, -2.2 + i * 0.88, 2.72 - (i % 2) * 0.16, 1.45, 0.3, PAPER[(i * 3 + 1) % 8] as Tone, i % 3, 9);
      for (let i = 0; i < 5; i++) paper(bench, -1.9 + i * 0.95, 2.04, 0.75, 0.34, PAPER[(i * 5 + 2) % 8] as Tone, 2, 9, false);
      break;
    case 1:
      heap(-1.7, 1.5, 0.2, tones('#e0402a', '#c82a2a', '#f0702a'));
      heap(0, 1.5, 0.22, tones('#f0a030', '#f8b848'));
      heap(1.7, 1.5, 0.17, tones('#8fc048', '#a8d058', '#6fa838'));
      for (let i = 0; i < 5; i++) m.ball(-1.9 + i * 0.95, 2.72, 1.35, [0.1, 0.26, 0.1], (i % 2 ? CLOTH[3] : CLOTH[0]) as Tone, 6, 5);
      break;
    case 2:
      for (let i = 0; i < 6; i++) {
        const x = -2.2 + i * 0.88;
        m.tube([[x, 3.5, 1.5], [x, 2.9, 1.5]], 0.025, 4, CREAM);
        heart(m, x, 2.62, 1.5, 0.34, new THREE.Color(i % 2 ? '#9a5a38' : '#b8683c'));
      }
      for (let i = 0; i < 5; i++) emblem(m, 0, -1.9 + i * 0.95, 2.02, 0.32, 0.9);
      break;
    case 3:
      for (let i = 0; i < 6; i++) pinwheel(m, -2.2 + i * 0.88, 2.9 + (i % 2) * 0.2, 1.4, 0.4, i * 0.7);
      for (let i = 0; i < 3; i++) m.lathe([-1.6 + i * 1.6, 1.68, 0.6], [0, 1, 0], [[0, 0.001], [0.001, 0.36], [0.1, 0.38], [0.44, 0.38], [0.54, 0.36], [0.541, 0.001]], 12, (_t, k) => (k === 2 || k === 3 ? CLOTH[(i * 2) % 8] : CREAM) as Tone);
      for (let i = 0; i < 4; i++) m.ball(-1.9 + i * 1.25, 1.9, 1.1, 0.22, CLOTH[(i * 3 + 2) % 8] as Tone, 10, 7);
      break;
    case 4:
      for (const x of [-1.5, 0.4]) {
        m.lathe([x, 1.68, 0.6], [0, 1, 0], [[0, 0.3], [0.1, 0.56], [0.6, 0.62], [0.85, 0.52], [0.9, 0.58], [0.96, 0.52], [0.8, 0.46], [0.78, 0.001]], 14, (t) => (t > 0.86 ? (CLOTH[6] as Tone) : BLACK));
        m.tube(circle(x, 2.42, 0.7, 10, 0.6).slice(0, 6), 0.05, 5, IRON[1] as Tone);
      }
      for (let i = 0; i < 5; i++) m.lathe([1.4 + (i % 3) * 0.42, 1.68 + (i > 2 ? 0.36 : 0), 0.7 + (i % 2) * 0.2], [0, 1, 0], [[0, 0.14], [0.32, 0.17], [0.33, 0.12]], 9, CLOTH[(i * 2 + 1) % 8] as Tone);
      for (let i = 0; i < 4; i++) m.ball(-2.1 + i * 0.5, 2.72, 1.4, [0.09, 0.34, 0.09], new THREE.Color('#c8683c'), 6, 5);
      break;
    case 5:
      for (let i = 0; i < 6; i++) {
        const x = -2.1 + i * 0.84;
        m.tube([[x, 1.68, 0.95], [x, 2.6, 0.95]], 0.035, 4, CREAM);
        plate(m, disc(x, 2.78, 0.32, 14), 1, 0.08, CLOTH[(i * 3) % 8] as Tone);
        m.tube(Array.from({ length: 18 }, (_, k): Point => [x + Math.cos(k * 0.7) * k * 0.0165, 2.78 + Math.sin(k * 0.7) * k * 0.0165, 1.03]), 0.035, 4, CREAM);
      }
      for (let i = 0; i < 4; i++) {
        const x = -1.7 + i * 1.12;
        m.lathe([x, 1.68, 0.35], [0, 1, 0], [[0, 0.3], [0.5, 0.32], [0.62, 0.2], [0.74, 0.22], [0.75, 0.001]], 10, (_t, k) => (k < 2 ? CLOTH[(i * 2 + 5) % 8] : CREAM) as Tone);
      }
      break;
    default:
      // Lanterns that are none: green, and somebody has painted a moon on them.
      for (let i = 0; i < 7; i++) {
        const x = -2.3 + i * 0.77;
        const y = 2.75 - (i % 2) * 0.26;
        bench('cap').ball(x, y, 1.5, 0.36, FAKES[i % 2] as Tone, 9, 7);
        plate(m, [...disc(x, y, 0.24, 10).slice(0, 8), [x + 0.06, y - 0.1]], 1.87, 0.02, BLACK);
      }
      for (let i = 0; i < 4; i++) bench('cap').ball(-1.8 + i * 1.2, 1.98, 0.75, 0.32, FAKES[i % 2] as Tone, 9, 7);
  }
}
const FAKES = [new THREE.Color('#8fe04a').multiplyScalar(1.5), new THREE.Color('#5ad08a').multiplyScalar(1.4)];

/** A stall: 6 units wide, its counter towards +Z. */
export function booth(assets: Assets, kind: number): string {
  return forge(assets, `booth_${kind}`, (bench) => {
    const wood = bench('wood');
    const cloth = bench('cloth');
    const [a, b] = (AWNING[kind] as readonly [string, string]).map((c) => new THREE.Color(c)) as [Tone, Tone];
    for (const x of [-2.6, 2.6]) for (const z of [-1.3, 1.15]) block(wood, x, 0, z, 0.24, z > 0 ? 3.7 : 4.4, 0.24, WOOD[2] as Tone, 0.04);
    for (let i = 0; i < 7; i++) block(wood, -2.16 + i * 0.72, 0.08, 1.12, 0.68, 1.42, 0.14, WOOD[(i * 3 + kind) % 4] as Tone, 0.04, i);
    block(wood, 0, 1.5, 0.72, 5.7, 0.18, 1.55, WOOD[3] as Tone, 0.06);
    for (let i = 0; i < 8; i++) block(wood, -2.24 + i * 0.64, 0, -1.3, 0.61, 3.7, 0.1, WOOD[(i * 5 + kind) % 4] as Tone, 0.03, i * 2);
    // A striped roof that hangs in front, with a scalloped edge.
    const profile = [[-1.8, 4.75], [-0.2, 4.4], [1.2, 3.86], [2.1, 3.3]] as const;
    const n = 11;
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [-3.05 + (6.1 * i) / n, -3.05 + (6.1 * (i + 1)) / n];
      const tone = i % 2 ? b : a;
      for (let k = 0; k < 3; k++) {
        const [z0, y0] = profile[k] as readonly [number, number];
        const [z1, y1] = profile[k + 1] as readonly [number, number];
        cloth.quad([[x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0]], tone, [0.86 + k * 0.03, 0.86 + k * 0.03, 1, 1]);
      }
      const mid = (x0 + x1) / 2;
      plate(cloth, [[x0, 3.32], [x0 + 0.06, 3.02], [mid, 2.86], [x1 - 0.06, 3.02], [x1, 3.32]], 2.11, 0.03, tone, 0.95);
    }
    wood.beam([-2.9, 3.62, 1.5], [2.9, 3.62, 1.5], 0.12, 0.12, WOOD[1] as Tone, 0.02);
    // The sign on the roof.
    for (const x of [-1, 1]) block(wood, x, 4.2, 0.1, 0.12, 0.9, 0.12, WOOD[2] as Tone, 0.02);
    block(wood, 0, 4.72, 0.2, 2.7, 1.2, 0.16, kind === FAKE ? BLACK : a, 0.1);
    emblem(cloth, [5, 1, 0, 5, 4, 2, 5][kind] as number, 0, 5.32, 0.44, 0.34);
    goods(bench, kind);
  });
}

// --------------------------------------------------------------------------------- people

export const GUESTS = 5;
/** Somebody in a cloak with a lampion, seen from above most of the time. About 3 units tall. */
export function guest(assets: Assets, kind: number): string {
  return forge(assets, `guest_${kind}`, (bench) => {
    const m = bench('cloth');
    const coat = CLOTH[[2, 0, 4, 5, 6][kind] as number] as Tone;
    const other = CLOTH[[3, 1, 6, 7, 2][kind] as number] as Tone;
    const face = SKIN[kind % 4] as Tone;
    const wide = kind === 1 ? 1.2 : kind === 3 ? 0.9 : 1;
    m.lathe([0, 0, 0], [0, 1, 0], [[0, 0.72 * wide], [0.12, 0.78 * wide], [0.9, 0.56 * wide], [1.7, 0.42 * wide], [2, 0.26], [2.05, 0.001]], 12, coat, (t, a) => 1 + 0.07 * (1 - t) * Math.sin(a * 6));
    m.lathe([0, 1.82, 0], [0, 1, 0], [[0, 0.44 * wide], [0.16, 0.36], [0.24, 0.001]], 10, other);
    m.ball(0, 2.4, 0.04, [0.4, 0.44, 0.4], face, 10, 8);
    m.ball(0, 2.36, 0.44, 0.09, face, 6, 5);
    for (const x of [-0.14, 0.14]) m.ball(x, 2.48, 0.39, 0.055, BLACK, 6, 5);
    if (kind === 0) m.lathe([0, 2.62, 0], [0, 1, 0], [[-0.02, 0.62], [0.05, 0.64], [0.1, 0.4], [0.6, 0.32], [0.66, 0.001]], 12, BLACK);
    else if (kind === 1) m.ball(0, 2.56, -0.08, [0.46, 0.4, 0.44], other, 10, 7);
    else if (kind === 2) m.tube([[0, 2.55, 0.02], [0, 2.95, -0.1], [0.05, 3.3, -0.4]], (t) => 0.46 * (1 - t * 0.85), 9, other);
    else if (kind === 3) {
      m.ball(0, 2.58, -0.1, [0.47, 0.42, 0.44], new THREE.Color('#8a4a2a'), 10, 7);
      for (const x of [-0.46, 0.46]) m.ball(x, 2.3, -0.1, [0.16, 0.34, 0.16], new THREE.Color('#8a4a2a'), 7, 6);
    } else m.lathe([0, 2.6, 0], [0, 1, 0], [[0, 0.72], [0.06, 0.72], [0.34, 0.3], [0.62, 0.001]], 12, GOLD[1] as Tone);
    // One arm holds the lampion, the other one something from the stalls.
    m.tube([[0.4 * wide, 1.62, 0.05], [0.68, 1.38, 0.3], [0.7, 1.5, 0.66]], 0.14, 7, coat);
    m.tube([[-0.4 * wide, 1.62, 0.05], [-0.66, 1.2, 0.2], [-0.5, 1.16, 0.56]], 0.14, 7, coat);
    m.tube([[0.7, 1.5, 0.66], [0.72, 1.86, 1.02]], 0.035, 4, WOOD[1] as Tone);
    paper(bench, 0.72, 1.5, 1.02, 0.27, PAPER[(kind * 3 + 1) % 8] as Tone, kind % 3, 9);
    if (kind % 2) heart(m, -0.5, 1.2, 0.72, 0.24, new THREE.Color('#b8683c'));
    else m.ball(-0.5, 1.2, 0.68, 0.2, CLOTH[(kind + 3) % 8] as Tone, 8, 6);
  });
}

// ----------------------------------------------------------------------------- fireworks

/** A rocket on its stick, pointing up from its foot. */
function rocket(bench: Bench, x: number, y: number, z: number, k: number, tone: Tone, lean = 0): void {
  const m = bench('cloth');
  const at = (h: number, dx = 0): Point => [x + Math.sin(lean) * h * k + dx, y + Math.cos(lean) * h * k, z];
  const axis: Point = [Math.sin(lean), Math.cos(lean), 0];
  bench('wood').tube([at(0, 0.12 * k), at(3.2, 0.12 * k)], 0.05 * k, 4, WOOD[3] as Tone);
  m.lathe(at(1.5), axis, [[0, 0.001], [0.001, 0.3 * k], [1.5 * k, 0.3 * k]], 10, (t) => (Math.floor(t * 5) % 2 ? CREAM : tone));
  m.lathe(at(3), axis, [[0, 0.44 * k], [0.8 * k, 0.001]], 10, GOLD[0] as Tone);
}

/** Crates full of rockets. */
export const fireCrate = (assets: Assets): string =>
  forge(assets, 'fire_crate', (bench) => {
    const wood = bench('wood');
    for (const z of [-0.95, 0.95]) for (let k = 0; k < 3; k++) block(wood, 0, 0.05 + k * 0.52, z, 3.2, 0.46, 0.14, WOOD[(k + (z > 0 ? 1 : 0)) % 4] as Tone, 0.04, k);
    for (const x of [-1.55, 1.55]) for (let k = 0; k < 3; k++) block(wood, x, 0.05 + k * 0.52, 0, 0.14, 0.46, 1.9, WOOD[(k + 2) % 4] as Tone, 0.04, k);
    for (const x of [-1.55, 1.55]) for (const z of [-0.98, 0.98]) block(wood, x, 0, z, 0.24, 1.8, 0.24, WOOD[2] as Tone, 0.04);
    plate(bench('cloth'), Array.from({ length: 10 }, (_, i): [number, number] => { const a = Math.PI / 2 + (i / 10) * TAU; const r = i % 2 ? 0.26 : 0.6; return [Math.cos(a) * r, 0.84 + Math.sin(a) * r]; }), 1.06, 0.05, CLOTH[3] as Tone);
    for (let i = 0; i < 7; i++) rocket(bench, -1.15 + (i % 4) * 0.76, 0.3, -0.45 + Math.floor(i / 4) * 0.8, 0.86 + (i % 3) * 0.08, CLOTH[(i * 3) % 8] as Tone, (i % 3) * 0.14 - 0.14);
  });

/** The big pile that should have waited until midnight. */
export const fireHeap = (assets: Assets): string =>
  forge(assets, 'fire_heap', (bench) => {
    const wood = bench('wood');
    const cloth = bench('cloth');
    for (let i = 0; i < 12; i++) {
      const row = i < 7 ? 0 : i < 11 ? 1 : 2;
      const x = row === 0 ? -7.8 + i * 2.6 : row === 1 ? -4 + (i - 7) * 2.6 : 0;
      const w = 2.4;
      const y = row * 2.3;
      block(wood, x, y, (i % 2) * 0.5, w, 2.2, 2.4, WOOD[i % 4] as Tone, 0.1, i);
      for (const dy of [0.12, 1.88]) block(wood, x, y + dy, (i % 2) * 0.5 + 0.08, w + 0.12, 0.26, 2.5, WOOD[2] as Tone, 0.04, i);
      plate(cloth, Array.from({ length: 10 }, (_, k): [number, number] => { const a = Math.PI / 2 + (k / 10) * TAU; const r = k % 2 ? 0.3 : 0.66; return [x + Math.cos(a) * r, y + 1.1 + Math.sin(a) * r]; }), (i % 2) * 0.5 + 1.26, 0.05, CLOTH[(i * 3 + 3) % 8] as Tone);
    }
    for (let i = 0; i < 9; i++) rocket(bench, -8.4 + i * 2.1, i % 2 ? 0 : 1.6, -2.6, 2 + (i % 3) * 0.3, CLOTH[(i * 3 + 2) % 8] as Tone, (i - 4) * 0.05);
    for (let i = 0; i < 4; i++) {
      const x = [-6.6, -2.4, 3, 7][i] as number;
      cloth.lathe([x, 0, 2.6], [0, 1, 0], [[0, 0.8], [1.5, 0.8], [1.52, 0.86], [1.8, 0.86], [1.82, 0.001]], 14, (t) => (Math.floor(t * 6) % 2 ? CREAM : (CLOTH[(i * 2) % 8] as Tone)));
    }
  });

// ------------------------------------------------------------------------------- the fair

/** A tent with a striped roof, its entrance towards +Z. */
export function tent(assets: Assets, kind: number): string {
  return forge(assets, `tent_${kind}`, (bench) => {
    const m = bench('cloth');
    const [a, b] = [CLOTH[[0, 2, 5][kind] as number] as Tone, CREAM];
    const n = 20;
    const [r, wall, top] = kind === 0 ? [11, 5.4, 15.5] : [6.4, 4.4, 10.5];
    const at = (i: number, far: number, y: number): Point => [Math.cos((i / n) * TAU) * far, y, Math.sin((i / n) * TAU) * far];
    for (let i = 0; i < n; i++) {
      const tone = i % 2 ? a : b;
      const door = i === n / 4 || i === n / 4 - 1;
      if (!door) m.quad([at(i + 1, r, 0), at(i, r, 0), at(i, r, wall), at(i + 1, r, wall)], tone, [0.72, 0.72, 1, 1]);
      const roof = [[r + 0.7, wall - 0.2], [r * 0.66, wall + (top - wall) * 0.32], [r * 0.3, wall + (top - wall) * 0.66], [0.12, top]] as const;
      for (let k = 0; k < 3; k++) {
        const [r0, y0] = roof[k] as readonly [number, number];
        const [r1, y1] = roof[k + 1] as readonly [number, number];
        m.quad([at(i + 1, r0, y0), at(i, r0, y0), at(i, r1, y1), at(i + 1, r1, y1)], tone, [0.86, 0.86, 1, 1]);
      }
      const [p, q] = [at(i, r + 0.7, wall - 0.2), at(i + 1, r + 0.7, wall - 0.2)];
      m.quad([[q[0], q[1] - 0.8, q[2]], [p[0], p[1] - 0.8, p[2]], p, q], i % 2 ? b : a, 0.9);
      if (i % 2 === 0) paper(bench, p[0] * 1.02, p[1] - 1.1, p[2] * 1.02, 0.36, PAPER[(i + kind) % 8] as Tone, 0, 8, false);
    }
    // Warm light inside, curtains to both sides of the entrance.
    plate(bench('glow'), [[-r * 0.32, 0], [r * 0.32, 0], [r * 0.32, wall - 0.6], [-r * 0.32, wall - 0.6]], r * 0.86, 0.05, new THREE.Color('#c8641e'), 0.5);
    for (const side of [-1, 1]) m.tube([[side * r * 0.16, wall - 0.3, r * 0.97], [side * r * 0.3, wall * 0.45, r * 0.96], [side * r * 0.3, 0, r * 0.97]], (t) => 0.5 - 0.2 * t, 7, a);
    bench('wood').tube([[0, top - 0.4, 0], [0, top + 2.4, 0]], 0.1, 5, WOOD[1] as Tone);
    plate(m, [[0.05, top + 2.4], [0.05, top + 1.2], [2.6, top + 1.8]], 0, 0.04, CLOTH[3] as Tone);
  });
}

/** The frame a swing boat hangs in. `half`: distance of its legs from the middle, `top`: height of the axle over the ground. */
export function swingFrame(assets: Assets, half: number, top: number): string {
  return forge(assets, `swing_frame_${Math.round(half)}_${Math.round(top)}`, (bench) => {
    const wood = bench('wood');
    const cloth = bench('cloth');
    const [p, q] = [CLOTH[0] as Tone, CREAM];
    for (const side of [-1, 1]) {
      for (const z of [-4.4, 4.4]) {
        const n = 9;
        for (let i = 0; i < n; i++) {
          const at = (t: number): Point => [side * (half + 1.6 * (1 - t)), top * t, z * (1 - t)];
          cloth.beam(at(i / n), at((i + 1) / n), 0.8, 0.8, i % 2 ? p : q, 0.06);
        }
      }
      wood.beam([side * (half + 1), top * 0.42, -2.6], [side * (half + 1), top * 0.42, 2.6], 0.4, 0.4, WOOD[1] as Tone, 0.05);
      plate(cloth, Array.from({ length: 12 }, (_, i): [number, number] => { const a = Math.PI / 2 + (i / 12) * TAU; const r = i % 2 ? 0.7 : 1.5; return [side * half + Math.cos(a) * r, top + 0.4 + Math.sin(a) * r]; }), 1, 0.2, GOLD[1] as Tone);
      paper(bench, side * (half - 1.6), top - 1.5, 0, 0.6, PAPER[side > 0 ? 0 : 4] as Tone, 0, 10);
    }
    wood.beam([-half - 0.6, top, 0], [half + 0.6, top, 0], 0.9, 0.9, WOOD[0] as Tone, 0.1);
    for (let i = 0; i < 9; i++) {
      const x = -half + 2.4 + (i * (half * 2 - 4.8)) / 8;
      bench('cap').ball(x, top + 0.66, 0.1, 0.24, lit.copy(PAPER[i % 8] as Tone).multiplyScalar(2).clone(), 8, 6);
    }
  });
}

/** A swing boat with two guests. Its middle is at the origin, its rods reach up to `long`. */
export function swingBoat(bench: Bench, r: number, long: number, seed: number): void {
  const cloth = bench('cloth');
  const gold = bench('gold');
  const main = CLOTH[[0, 2, 5, 4][seed % 4] as number] as Tone;
  const keel = (x: number): number => -r * 0.92 + 0.92 * r * (Math.abs(x) / r) ** 2.4;
  const edge = (x: number): number => -r * 0.02 + 0.66 * r * (Math.abs(x) / r) ** 3;
  const n = 12;
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [-r + (2 * r * i) / n, -r + (2 * r * (i + 1)) / n];
    cloth.board(x0, x1, [keel(x0), keel(x1)], [edge(x0), edge(x1)], 1.05, 2.1, main, 0.01);
    cloth.board(x0, x1, [keel(x0) * 0.5 + edge(x0) * 0.5 - 0.16, keel(x1) * 0.5 + edge(x1) * 0.5 - 0.16], [keel(x0) * 0.5 + edge(x0) * 0.5 + 0.16, keel(x1) * 0.5 + edge(x1) * 0.5 + 0.16], 1.12, 2.24, CREAM, 0.01);
  }
  for (const z of [-1.1, 1.1]) gold.tube(Array.from({ length: 13 }, (_, i): Point => { const x = -r + (2 * r * i) / 12; return [x, edge(x) + 0.04, z]; }), 0.1, 6, GOLD[1] as Tone);
  for (const side of [-1, 1]) {
    gold.ball(side * r, r * 0.76, 0, [0.24, 0.3, 0.5], GOLD[1] as Tone, 9, 7);
    for (const z of [-1, 1]) cloth.beam([side * r * 0.72, edge(r * 0.72), z], [side * 0.3, long, z * 0.35], 0.18, 0.18, CREAM, 0.02);
    // Two happy heads look over the edge.
    const x = side * r * 0.36;
    cloth.lathe([x, -0.5, 0.1], [0, 1, 0], [[0, 0.42], [0.8, 0.36], [1, 0.001]], 9, CLOTH[(seed * 3 + (side > 0 ? 1 : 4)) % 8] as Tone);
    cloth.ball(x, 0.78, 0.15, 0.36, SKIN[(seed + (side > 0 ? 1 : 0)) % 4] as Tone, 10, 7);
    cloth.lathe([x, 0.94, 0.12], [0, 1, 0], [[0, 0.42], [0.08, 0.4], [0.7, 0.001]], 9, CLOTH[(seed * 5 + (side > 0 ? 3 : 0)) % 8] as Tone);
    for (const dx of [-0.12, 0.12]) cloth.ball(x + dx, 0.86, 0.48, 0.05, BLACK, 5, 4);
  }
  for (const side of [-1, 1]) paper(bench, side * r * 0.94, r * 0.2, 1.05, 0.26, PAPER[(seed + side + 1) % 8] as Tone, 0, 8, false);
}

/** Two crossed sticks with paper and a long tail. */
export function kite(assets: Assets, kind: number): string {
  return forge(assets, `kite_far_${kind}`, (bench) => {
    const m = bench('cloth');
    const [a, b] = [CLOTH[[0, 2, 3, 5][kind] as number] as Tone, CLOTH[[3, 1, 0, 7][kind] as number] as Tone];
    const points = [[0, 1.5], [-1.05, 0.45], [0, -1.6], [1.05, 0.45]] as const;
    for (let i = 0; i < 4; i++) {
      const [p, q] = [points[i] as readonly [number, number], points[(i + 1) % 4] as readonly [number, number]];
      plate(m, [[0, 0.45], p, q], 0, 0.03, i % 2 ? a : b);
    }
    const tail = Array.from({ length: 14 }, (_, i): Point => [Math.sin(i * 0.8) * 0.5, -1.6 - i * 0.42, -i * 0.12]);
    m.tube(tail, 0.05, 4, CREAM);
    for (let i = 2; i < 14; i += 3) {
      const [x, y, z] = tail[i] as Point;
      for (const side of [-1, 1]) plate(m, side > 0 ? [[x, y], [x + 0.42, y - 0.2], [x + 0.42, y + 0.2]] : [[x, y], [x - 0.42, y + 0.2], [x - 0.42, y - 0.2]], z, 0.02, i % 2 ? a : b);
    }
  });
}

/** Parts of a ride that turns: what stands still, what turns, and what hangs on it and stays upright. */
export interface Ride {
  still: THREE.Group;
  turning: THREE.Group;
  hanging: THREE.Group;
  /** Places of the hanging parts at rest: their angle, and distance from the axle. */
  seats: number;
  radius: number;
}

/** The big wheel. Its axle lies along Z at the origin, `down` above the ground. */
export function bigWheel(radius: number, down: number): Ride {
  const seats = 12;
  const still = build((bench) => {
    const metal = bench('metal');
    for (const z of [-2.6, 2.6]) {
      for (const side of [-1, 1]) metal.beam([0, 0, z], [side * radius * 0.52, -down, z * 1.5], 0.9, 0.9, IRON[0] as Tone, 0.1);
      metal.beam([-radius * 0.27, -down * 0.52, z * 1.25], [radius * 0.27, -down * 0.52, z * 1.25], 0.6, 0.6, IRON[2] as Tone, 0.06);
    }
    metal.lathe([0, 0, -3.4], [0, 0, 1], [[0, 0.001], [0.001, 1.4], [6.8, 1.4], [6.801, 0.001]], 16, IRON[1] as Tone);
    // A hut for the tickets.
    const wood = bench('wood');
    block(wood, 0, -down, 5.4, 5, 4, 3.4, CLOTH[0] as Tone, 0.14);
    block(wood, 0, -down + 4, 5.4, 6, 0.5, 4.4, CREAM, 0.12);
  });
  const turning = build((bench) => {
    const metal = bench('metal');
    const lights = bench('glow');
    for (const z of [-1.8, 1.8]) {
      metal.tube(circle(0, 0, radius, 48, z), 0.42, 6, CREAM, { closed: true });
      metal.tube(circle(0, 0, radius * 0.62, 36, z), 0.3, 5, CLOTH[0] as Tone, { closed: true });
      for (let i = 0; i < seats; i++) {
        const a = (i / seats) * TAU;
        metal.beam([Math.cos(a) * 1.2, Math.sin(a) * 1.2, z], [Math.cos(a) * radius, Math.sin(a) * radius, z], 0.42, 0.42, (i % 2 ? CREAM : CLOTH[0]) as Tone, 0.03);
      }
    }
    for (let i = 0; i < seats; i++) {
      const a = (i / seats) * TAU;
      metal.beam([Math.cos(a) * radius, Math.sin(a) * radius, -1.9], [Math.cos(a) * radius, Math.sin(a) * radius, 1.9], 0.3, 0.3, GOLD[0] as Tone, 0.03);
    }
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      lights.ball(Math.cos(a) * (radius + 0.5), Math.sin(a) * (radius + 0.5), 2, 0.62, PAPER[i % 8] as Tone, 7, 5);
      if (i % 3 === 0) lights.ball(Math.cos(a) * radius * 0.62, Math.sin(a) * radius * 0.62, 2, 0.5, PAPER[(i / 3) % 8] as Tone, 7, 5);
    }
    for (let i = 0; i < seats; i++) for (let k = 2; k < 8; k++) {
      const a = (i / seats) * TAU;
      lights.ball(Math.cos(a) * radius * (k / 8.4), Math.sin(a) * radius * (k / 8.4), 2.2, 0.32, PAPER[(i + k) % 8] as Tone, 6, 4);
    }
  });
  const hanging = build((bench) => {
    const m = bench('cloth');
    m.lathe([0, -3.4, 0], [0, 1, 0], [[0, 0.9], [0.2, 1.3], [1.2, 1.5], [1.3, 1.6], [1.36, 1.3], [0.4, 1.1], [0.41, 0.001]], 12, CREAM);
    for (const [x, z] of [[-1.2, 0], [1.2, 0], [0, -1.2], [0, 1.2]] as const) m.tube([[x, -2.2, z], [x * 0.9, -0.5, z * 0.9]], 0.07, 4, CREAM);
    m.lathe([0, -0.6, 0], [0, 1, 0], [[0, 1.8], [0.1, 1.8], [0.7, 0.9], [1, 0.1], [1.01, 0.001]], 12, CREAM);
    m.ball(-0.4, -1.7, 0.2, 0.42, SKIN[0] as Tone, 8, 6);
    m.ball(0.5, -1.75, 0.1, 0.42, SKIN[1] as Tone, 8, 6);
  });
  return { still, turning, hanging, seats, radius };
}

/** The merry-go-round: horses under a striped roof. Its foot is at the origin. */
export function merryGoRound(): Ride {
  const seats = 10;
  const r = 8;
  const still = build((bench) => {
    const wood = bench('wood');
    wood.lathe([0, 0, 0], [0, 1, 0], [[0, r + 1.4], [0.5, r + 1.4], [0.52, r + 0.6], [0.9, r + 0.6], [0.92, 0.001]], 28, WOOD[1] as Tone);
  });
  const turning = build((bench) => {
    const m = bench('cloth');
    const gold = bench('gold');
    const lights = bench('glow');
    const n = 20;
    const at = (i: number, far: number, y: number): Point => [Math.cos((i / n) * TAU) * far, y, Math.sin((i / n) * TAU) * far];
    m.lathe([0, 0.94, 0], [0, 1, 0], [[0, 0.001], [0.001, 2.4], [0.3, 2.2], [6, 1.9], [6.4, 2.6], [6.41, 0.001]], 12, (_t, i) => (i % 2 ? (CLOTH[2] as Tone) : CREAM));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      gold.ball(Math.cos(a) * 2.02, 4, Math.sin(a) * 2.02, [0.5, 1.2, 0.5], GOLD[1] as Tone, 9, 7);
    }
    for (let i = 0; i < n; i++) {
      const tone = i % 2 ? (CLOTH[0] as Tone) : CREAM;
      const roof = [[r + 0.9, 7.2], [r * 0.6, 9], [r * 0.2, 11.2], [0.1, 12.6]] as const;
      for (let k = 0; k < 3; k++) {
        const [r0, y0] = roof[k] as readonly [number, number];
        const [r1, y1] = roof[k + 1] as readonly [number, number];
        m.quad([at(i + 1, r0, y0), at(i, r0, y0), at(i, r1, y1), at(i + 1, r1, y1)], tone, [0.88, 0.88, 1, 1]);
      }
      m.quad([at(i + 1, r + 0.9, 6.1), at(i, r + 0.9, 6.1), at(i, r + 0.9, 7.2), at(i + 1, r + 0.9, 7.2)], i % 2 ? CREAM : (CLOTH[2] as Tone), 1);
      const [x, y, z] = at(i + 0.5, r + 1, 6.1);
      lights.ball(x, y, z, 0.26, PAPER[i % 8] as Tone, 7, 5);
      const [x2, y2, z2] = at(i, r + 0.96, 7.25);
      lights.ball(x2, y2, z2, 0.18, PAPER[2] as Tone, 6, 4);
    }
    for (let i = 0; i < seats; i++) {
      const [x, , z] = [Math.cos((i / seats) * TAU) * r * 0.78, 0, Math.sin((i / seats) * TAU) * r * 0.78];
      gold.tube([[x, 0.9, z], [x, 8.4, z]], 0.09, 6, GOLD[1] as Tone);
    }
    gold.ball(0, 13, 0, 0.55, GOLD[1] as Tone, 10, 7);
  });
  // A horse in full gallop, its head towards +X.
  const hanging = build((bench) => {
    const m = bench('cloth');
    const white = CREAM;
    m.ball(0, 0, 0, [1.05, 0.52, 0.44], white, 14, 9);
    m.tube([[0.75, 0.15, 0], [1.1, 0.75, 0], [1.28, 1.15, 0]], (t) => 0.38 - 0.13 * t, 9, white);
    m.ball(1.56, 1.2, 0, [0.48, 0.25, 0.22], white, 10, 7);
    for (const z of [-0.12, 0.12]) m.crystal([1.28, 1.38, z], [-0.1, 1, 0], 0.3, 0.08, 4, white, white);
    for (let i = 0; i < 5; i++) m.ball(0.74 + i * 0.13, 0.62 + i * 0.2, 0, [0.16, 0.2, 0.1], GOLD[1] as Tone, 7, 5);
    m.tube([[-1, 0.15, 0], [-1.4, 0.2, 0], [-1.6, -0.3, 0]], (t) => 0.17 * (1 - 0.6 * t), 6, GOLD[1] as Tone);
    for (const [x, z, k] of [[-0.62, -0.3, -0.7], [-0.62, 0.3, -0.35], [0.6, -0.3, 0.8], [0.6, 0.3, 0.45]] as const) m.tube([[x, -0.25, z], [x + k * 0.5, -0.85, z], [x + k * 1.1, -1.1, z]], 0.12, 6, white);
    m.ball(0, 0.36, 0, [0.44, 0.2, 0.5], CLOTH[0] as Tone, 10, 6);
    m.tube(circle(1.42, 1.08, 0.24, 8, 0), 0.04, 4, CLOTH[0] as Tone, { closed: true });
  });
  return { still, turning, hanging, seats, radius: r * 0.78 };
}
