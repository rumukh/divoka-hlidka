import * as THREE from 'three';

import { noise3 } from '../../core/noise';
import type { Entity } from '../../game/types';
import type { Assets } from '../assets';
import { type Mesher, type Point, type Tone, tones } from '../mesher';
import { roman } from './clock-kit';
import { type Bench, block, circle, CLOTH, disc, forge, GOLD, IRON, plate, sag, slab, WOOD } from './town-kit';

/** Things of the castle above the clouds: walls and towers, armour, torches, cannons and the tournament. */

const TAU = Math.PI * 2;
const ASHLAR = tones('#b6b0cc', '#9c96b8', '#cfc8de', '#8a84a8');
const STEEL = tones('#8c98b4', '#b8c2d6', '#66718e');
const SLATE = tones('#4a5a98', '#5a6cb0', '#3c4880');
const FLAME = tones('#ffb03a', '#ff7a24', '#ffe08a');
const WARM = new THREE.Color('#ffae4a');
const COLD = new THREE.Color('#1c2850');
const RED = new THREE.Color('#c02a3e');
const CREAM = new THREE.Color('#fff0dc');
const mixed = new THREE.Color();

/** The outline of a pointed window. */
const lancet = (x: number, y: number, w: number, tall: number, n = 5): [number, number][] => [
  [x - w, y],
  [x + w, y],
  ...Array.from({ length: n + 1 }, (_, i): [number, number] => { const a = (i / n) * 1.05; return [x - w + 2 * w * Math.cos(a), y + tall + 2 * w * Math.sin(a) * 0.9]; }),
  ...Array.from({ length: n }, (_, i): [number, number] => { const a = ((n - 1 - i) / n) * 1.05; return [x + w - 2 * w * Math.cos(a), y + tall + 2 * w * Math.sin(a) * 0.9]; }),
];

// ------------------------------------------------------------------------- walls and towers

/** A wall with battlements across the way, on both sides of it from `near` to `far`. It rises `high` and goes down `deep`. */
export function terrace(assets: Assets, near: number, far: number, high: number, deep: number): string {
  return forge(assets, `terrace_${near}_${far}`, (bench) => {
    const stone = bench('stone');
    const n = 5;
    for (const side of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const [p, q] = [near + ((far - near) * i) / n, near + ((far - near) * (i + 1)) / n];
        const [a, b] = side > 0 ? [p, q] : [-q, -p];
        slab(stone, [[a, -deep, 0], [b, -deep, 0], [b, high, 0], [a, high, 0]], ASHLAR[0] as Tone, [0.6, 0.6, 1, 1]);
      }
      block(stone, (side * (near + far)) / 2, high, -1, far - near, 0.5, 2.6, ASHLAR[2] as Tone, 0.12);
      for (let x = near + 1.6; x < far - 1; x += 3.5) block(stone, side * x, high + 0.5, -0.5, 2, 1.5, 1.4, ASHLAR[x % 2 > 1 ? 2 : 0] as Tone, 0.14, x);
    }
  });
}
/** A round tower with a pointed roof. Its top edge is at the origin, it goes down `deep`. */
export function roundTower(assets: Assets, kind: number, r: number, deep: number): string {
  return forge(assets, `round_tower_${kind}_${Math.round(r)}`, (bench) => {
    const stone = bench('stone');
    const roof = bench('roof');
    const glass = bench('window');
    const n = 22;
    stone.lathe([0, -deep, 0], [0, 1, 0], [[0, r * 1.12], [deep * 0.6, r], [deep - 6, r], [deep - 5.2, r * 1.24], [deep - 1.4, r * 1.24], [deep - 1.4, r * 1.06], [deep - 1.3, 0.001]], n, (t) => mixed.copy(ASHLAR[0] as Tone).multiplyScalar(0.62 + 0.42 * t));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const c = Math.cos(a) * r * 1.16;
      const s = Math.sin(a) * r * 1.16;
      stone.beam([c, -1.6, s], [c, 0.6, s], r * 0.3, r * 0.3, ASHLAR[2] as Tone, 0.1, i);
    }
    for (let y = -11; y > -deep + 6; y -= 13) stone.lathe([0, y, 0], [0, 1, 0], [[0, r], [0.2, r * 1.07], [0.9, r * 1.07], [1.1, r]], n, ASHLAR[2] as Tone);
    if (kind % 3 !== 2) {
      const high = r * (kind % 3 ? 2.6 : 3.4);
      stone.lathe([0, -1.4, 0], [0, 1, 0], [[0, r * 0.84], [5, r * 0.84]], n, ASHLAR[1] as Tone);
      roof.lathe([0, 3.4, 0], [0, 1, 0], [[0, r * 1.16], [high * 0.3, r * 0.68], [high, 0.08]], n, (_t, i) => (i % 2 ? SLATE[0] : SLATE[1]) as Tone);
      bench('gold').lathe([0, 3.4 + high, 0], [0, 1, 0], [[-0.3, 0.2], [0.2, 0.42], [0.6, 0.12], [2.6, 0.06], [2.61, 0.001]], 8, GOLD[1] as Tone);
      const top = 3.4 + high + 2.4;
      bench('cloth').quad([[0.05, top - 1.5, 0], [3.4, top - 1.1, 0.3], [3.2, top - 0.3, 0.3], [0.05, top, 0]], RED, 1);
      for (let i = 0; i < 6; i++) loophole(glass, stone, (i / 6) * TAU + 0.3, r * 0.85, 0.2, 0.42, 1.5, i % 3 ? WARM : COLD);
    }
    for (let k = 0; k < 9; k++) loophole(glass, stone, k * 2.4, r * 1.01, -10 - k * 5.4, 0.5, 1.7, k % 4 === 3 ? COLD : WARM);
  });
}

/** A narrow lit window on a round wall. */
function loophole(glass: Mesher, stone: Mesher, a: number, r: number, y: number, w: number, tall: number, tone: Tone): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const at = (u: number, v: number, out: number): Point => [c * (r + out) - s * u, y + v, s * (r + out) + c * u];
  const q = (grow: number, out: number): [Point, Point, Point, Point] => [at(w + grow, -grow, out), at(-w - grow, -grow, out), at(-w - grow, tall + grow, out), at(w + grow, tall + grow, out)];
  stone.quad(q(0.22, 0.1), ASHLAR[2] as Tone);
  glass.quad(q(0, 0.18), tone);
  const tip = (grow: number, out: number, m: Mesher, color: Tone): void => m.quad([at(w + grow, tall + grow, out), at(-w - grow, tall + grow, out), at(-0.02, tall + w * 1.7 + grow, out), at(0.02, tall + w * 1.7 + grow, out)], color);
  tip(0.22, 0.1, stone, ASHLAR[2] as Tone);
  tip(0, 0.18, glass, tone);
}

/** A slender tower of the inner castle, square, with a steep roof and little turrets. Its eaves are at the origin. */
export function spire(assets: Assets, kind: number, deep: number): string {
  return forge(assets, `spire_${kind}`, (bench) => {
    const stone = bench('stone');
    const roof = bench('roof');
    const glass = bench('window');
    const gold = bench('gold');
    const w = 5.4 + kind * 0.8;
    const high = 17 + kind * 6;
    for (let y = 0; y > -deep; y -= 14) {
      const shade = 1 + (y / deep) * 0.45;
      const [y0, y1] = [Math.max(-deep, y - 14), y];
      for (const [p, q] of [[[-w, w], [w, w]], [[w, w], [w, -w]], [[w, -w], [-w, -w]], [[-w, -w], [-w, w]]] as const) stone.quad([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], mixed.copy(ASHLAR[kind % 2] as Tone).multiplyScalar(shade), [0.86, 0.86, 1, 1]);
    }
    block(stone, 0, -1, 0, w * 2 + 1.8, 1.6, w * 2 + 1.8, ASHLAR[2] as Tone, 0.2);
    roof.lathe([0, 0.6, 0], [0, 1, 0], [[0, (w + 0.8) * 1.414], [high * 0.24, w * 0.98], [high, 0.08]], 4, (_t, i) => (i % 2 ? SLATE[1] : SLATE[0]) as Tone);
    for (const x of [-w, w]) for (const z of [-w, w]) {
      stone.lathe([x, -8, z], [0, 1, 0], [[0, 0.3], [2.4, 1.3], [9.4, 1.3], [9.6, 1.6], [10.4, 1.6]], 10, ASHLAR[2] as Tone);
      roof.lathe([x, 2.3, z], [0, 1, 0], [[0, 1.8], [5.6, 0.05]], 10, SLATE[1] as Tone);
      gold.ball(x, 8, z, 0.24, GOLD[1] as Tone, 7, 5);
    }
    gold.lathe([0, 0.6 + high, 0], [0, 1, 0], [[-0.2, 0.24], [0.4, 0.5], [1, 0.12], [3.4, 0.06], [3.41, 0.001]], 8, GOLD[1] as Tone);
    bench('cloth').quad([[0.06, high + 1.6, 0], [4, high + 2.2, 0.4], [3.6, high + 3.2, 0.4], [0.06, high + 3.6, 0]], kind % 2 ? (CLOTH[2] as Tone) : RED, 1);
    for (const z of [w + 0.06]) {
      for (let k = 0; k < 6; k++) for (const x of [-2.2, 2.2]) {
        const y = -9 - k * 7;
        plate(stone, lancet(x, y - 0.3, 1.15, 2.9), z + 0.1, 0.2, ASHLAR[2] as Tone);
        plate(glass, lancet(x, y, 0.8, 2.6), z + 0.2, 0.05, (k * 3 + (x > 0 ? 1 : 0) + kind) % 4 === 0 ? COLD : WARM);
      }
    }
    for (const side of [-1, 1]) for (let k = 0; k < 6; k++) {
      const y = -9 - k * 7;
      const z = [-2.2, 2.2][k % 2] as number;
      glass.quad([[side * (w + 0.1), y, z + side * 0.8], [side * (w + 0.1), y, z - side * 0.8], [side * (w + 0.1), y + 3.2, z - side * 0.8], [side * (w + 0.1), y + 3.2, z + side * 0.8]], k % 3 ? WARM : COLD);
    }
  });
}

/** Three teeth of a battlement, 9 units along X, with their foot at the origin. */
export const merlons = (assets: Assets): string =>
  forge(assets, 'castle_merlons', (bench) => {
    const stone = bench('stone');
    block(stone, 0, 0, 0, 9.02, 1.3, 1.5, ASHLAR[1] as Tone, 0.06);
    for (const x of [-3, 0, 3]) {
      block(stone, x, 1.2, 0, 1.75, 2, 1.5, ASHLAR[0] as Tone, 0.12, x);
      block(stone, x, 3.1, 0, 2.05, 0.4, 1.9, ASHLAR[2] as Tone, 0.1, x);
    }
  });

/** A dial for the light of the moon, to be laid into a floor: twelve hours around a slanting blade. Faces +Z. */
export const moonDial = (assets: Assets): string =>
  forge(assets, 'castle_moon_dial', (bench) => {
    const stone = bench('stone');
    const gold = bench('gold');
    const ink = bench('cloth');
    const night = new THREE.Color('#33449a');
    plate(stone, disc(0, 0, 17.4, 48), 0.1, 0.4, ASHLAR[2] as Tone);
    plate(stone, disc(0, 0, 10.6, 40), 0.16, 0.2, ASHLAR[1] as Tone);
    for (const r of [17.2, 10.8]) gold.tube(circle(0, 0, r, 48, 0.12), 0.26, 5, GOLD[0] as Tone, { closed: true });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      roman(ink, i || 12, (u, v) => [s * (14 + v * 3.6) + c * u * 3.6, c * (14 + v * 3.6) - s * u * 3.6, 0.16], night, 0.5, 0.16);
      // A star with long and short points.
      const long = i % 3 ? 6.4 : 9.8;
      const at = (r: number, b: number): [number, number] => [Math.sin(a + b) * r, Math.cos(a + b) * r];
      for (const [side, tone] of [[1, GOLD[1]], [-1, night]] as const) {
        const half: [number, number][] = [[0, 0], at(long, 0), at(2.9, side * 0.262)];
        plate(side > 0 ? gold : ink, side > 0 ? half.reverse() : half, 0.22 + (i % 3 ? 0 : 0.05), 0.06, tone as Tone);
      }
    }
    gold.tube([[0, -5, 0.2], [0, 6.4, 3]], 0.24, 7, GOLD[1] as Tone);
    gold.tube([[0, 6.4, 0.2], [0, 6.4, 3]], 0.2, 7, GOLD[0] as Tone);
    gold.ball(0, 6.4, 3, 0.5, GOLD[1] as Tone, 10, 7);
  });

/** Pillars and pointed ribs of a vault. */
export function vault(assets: Assets, half: number, floor: number, spring: number, top: number): string {
  return forge(assets, `castle_vault_${Math.round(half)}`, (bench) => {
    const stone = bench('stone');
    for (const side of [-1, 1]) {
      const x = side * (half - 0.8);
      block(stone, x, floor, 0, 2.6, 1.4, 3, ASHLAR[1] as Tone, 0.16);
      stone.lathe([x, floor + 1.3, 0], [0, 1, 0], [[0, 1.2], [0.4, 0.95], [spring - floor - 2.6, 0.95], [spring - floor - 2, 1.4], [spring - floor - 1.3, 1.5]], 14, ASHLAR[0] as Tone);
      for (const z of [-0.95, 0.95]) stone.lathe([x - side * 0.5, floor + 1.3, z], [0, 1, 0], [[0, 0.5], [spring - floor - 1.6, 0.42]], 8, ASHLAR[2] as Tone);
      const n = 9;
      const at = (i: number): Point => {
        const t = i / n;
        // Half of a pointed arch.
        const a = t * 1.12;
        const r = half * 1.18;
        return [side * (half - 0.8 - r * (1 - Math.cos(a)) * ((half - 0.8) / (r * (1 - Math.cos(1.12))))), spring + ((top - spring) * Math.sin(a)) / Math.sin(1.12), 0];
      };
      for (let i = 0; i < n; i++) stone.beam(at(i), at(i + 1), 1.15, 1.7, ASHLAR[i % 2 ? 0 : 2] as Tone, 0.1, i);
    }
    bench('gold').lathe([0, top - 0.7, 0], [0, -1, 0], [[0, 1.3], [0.5, 1.4], [1.1, 0.6], [1.5, 0.001]], 12, GOLD[0] as Tone);
  });
}

/** A tall window of coloured glass, facing +Z, its foot at the origin. */
export function stained(assets: Assets, kind: number): string {
  return forge(assets, `castle_window_${kind}`, (bench) => {
    const stone = bench('stone');
    const glass = bench('window');
    const [w, tall] = [2.5, 9.4];
    plate(stone, lancet(0, -0.7, w + 0.8, tall + 0.6, 7), 0.1, 0.5, ASHLAR[2] as Tone);
    const palette = [['#ff5a4a', '#ffc04a', '#4a8aff', '#ffe8b0'], ['#4aa0ff', '#9a6aff', '#5ae0d0', '#ffe8b0'], ['#ffb03a', '#ff6a8a', '#6ad07a', '#ffe8b0']][kind % 3]?.map((c) => new THREE.Color(c)) as Tone[];
    // Small panes in a pattern that repeats upwards; outside of the pointed arch they are left out.
    const inside = (x: number, y: number): boolean => Math.abs(x) < w - 0.05 && (y < tall || Math.hypot(x + Math.sign(-x || 1) * -w, (y - tall) / 0.9) < 2 * w - 0.2);
    const size = 0.62;
    for (let j = 0; j * size < tall + 4; j++) for (let i = -4; i < 4; i++) {
      const [x, y] = [(i + 0.5) * size, (j + 0.5) * size];
      if (!inside(x, y) || !inside(x + Math.sign(x) * size * 0.4, y + size * 0.4)) continue;
      const d = Math.abs(i + 0.5) + Math.abs(((j + 3) % 8) - 3.5);
      const h = size * 0.45;
      glass.quad([[x - h, y - h, 0.2], [x + h, y - h, 0.2], [x + h, y + h, 0.2], [x - h, y + h, 0.2]], palette[d < 2 ? 1 : d < 3.2 ? 0 : d < 4.4 ? 3 : 2] as Tone, 0.62 + ((i * 7 + j * 3) % 5) * 0.09);
    }
    stone.beam([0, 0, 0.3], [0, tall + 1.4, 0.3], 0.3, 0.3, ASHLAR[2] as Tone, 0.03);
    for (const y of [3.2, 6.4]) stone.beam([-w, y, 0.3], [w, y, 0.3], 0.26, 0.26, ASHLAR[2] as Tone, 0.03);
  });
}

// ----------------------------------------------------------------------------- furniture

/** A suit of armour on guard, about 5 units tall, with a halberd or with sword and shield. */
export function armour(assets: Assets, kind: number): string {
  return forge(assets, `castle_armour_${kind}`, (bench) => {
    const m = bench('metal');
    const gold = bench('gold');
    const cloth = bench('cloth');
    const colour = [RED, CLOTH[2] as Tone, CLOTH[3] as Tone][kind % 3] as Tone;
    block(bench('stone'), 0, 0, 0, 2.3, 0.5, 2.1, ASHLAR[1] as Tone, 0.1);
    for (const x of [-0.42, 0.42]) {
      m.lathe([x, 0.5, 0], [0, 1, 0], [[0, 0.3], [0.2, 0.34], [0.9, 0.24], [1.1, 0.33], [1.3, 0.28], [2.1, 0.34]], 10, STEEL[1] as Tone);
      m.ball(x, 0.62, 0.3, [0.27, 0.18, 0.46], STEEL[0] as Tone, 8, 6);
    }
    m.lathe([0, 2.4, 0], [0, 1, 0], [[0, 0.78], [0.24, 0.62], [0.4, 0.56], [0.9, 0.78], [1.4, 0.74], [1.66, 0.4], [1.7, 0.001]], 14, STEEL[1] as Tone);
    cloth.lathe([0, 2.1, 0], [0, 1, 0], [[0, 0.86], [0.5, 0.66]], 14, colour);
    for (const side of [-1, 1]) {
      m.ball(side * 0.84, 3.86, 0, [0.38, 0.34, 0.38], STEEL[0] as Tone, 10, 7);
      m.tube([[side * 0.92, 3.7, 0], [side * 1.08, 3, 0.12], [side * 0.98, 2.5, 0.52]], (t) => 0.22 - 0.04 * t, 8, STEEL[1] as Tone);
      m.ball(side * 0.98, 2.44, 0.6, 0.22, STEEL[2] as Tone, 8, 6);
    }
    // The helmet: the visor is dark, and nobody knows who is inside.
    m.lathe([0, 4.02, 0], [0, 1, 0], [[0, 0.32], [0.14, 0.44], [0.66, 0.45], [0.98, 0.26], [1.06, 0.001]], 14, STEEL[1] as Tone);
    block(cloth, 0, 4.4, 0.4, 0.56, 0.08, 0.1, new THREE.Color('#10142c'), 0.01);
    for (const x of [-0.16, 0, 0.16]) block(cloth, x, 4.12, 0.42, 0.05, 0.2, 0.06, new THREE.Color('#10142c'), 0.01);
    gold.tube(circle(0, 0, 0.45, 14).map(([x, z]): Point => [x, 4.62, z]), 0.05, 5, GOLD[1] as Tone, { closed: true });
    cloth.tube([[0, 5, -0.05], [0, 5.5, -0.16], [0, 5.46, -0.62], [0, 4.9, -0.86]], (t) => 0.18 * (1 - t * 0.5), 7, colour);
    if (kind % 2 === 0) {
      const x = 1.02;
      bench('metal').tube([[x, 0.5, 0.7], [x, 6.6, 0.7]], 0.09, 6, WOOD[1] as Tone);
      plate(m, [[x + 0.06, 5.2], [x + 0.5, 4.9], [x + 0.95, 5.3], [x + 0.98, 6], [x + 0.6, 6.3], [x + 0.06, 6]], 0.74, 0.08, STEEL[1] as Tone);
      plate(m, [[x - 0.06, 5.9], [x - 0.7, 5.6], [x - 0.06, 5.35]], 0.74, 0.08, STEEL[1] as Tone);
      m.crystal([x, 6.5, 0.7], [0, 1, 0], 1.2, 0.16, 4, STEEL[1] as Tone, STEEL[1] as Tone);
    } else {
      plate(m, [[-1.6, 1.5], [-1, 0.9], [-0.4, 1.5], [-0.4, 3], [-1.6, 3]], 0.86, 0.12, colour);
      plate(gold, [[-1.24, 2.5], [-0.76, 2.5], [-1, 1.6]], 0.94, 0.06, GOLD[1] as Tone);
      m.beam([1, 0.6, 0.7], [1, 2.4, 0.7], 0.22, 0.08, STEEL[1] as Tone, 0.02);
      gold.beam([0.66, 2.44, 0.7], [1.34, 2.44, 0.7], 0.12, 0.14, GOLD[1] as Tone, 0.02);
    }
  });
}

/** A long banner that hangs from its rod at the origin, 4.4 wide and 9 long, seen from both sides. */
export function banner(assets: Assets, kind: number): string {
  return forge(assets, `castle_banner_${kind}`, (bench) => {
    const cloth = bench('cloth');
    const gold = bench('gold');
    const main = [RED, CLOTH[2] as Tone, new THREE.Color('#6a3aa0')][kind % 3] as Tone;
    const [w, tall, n] = [2.2, 9, 9];
    const fold = (y: number): number => 0.22 * Math.sin(y * 0.8 + kind) * Math.min(1, -y / 3);
    for (let i = 0; i < n; i++) {
      const [y1, y0] = [(-i / n) * tall, (-(i + 1) / n) * tall];
      const tip = i === n - 1;
      // Gold along both edges, the field between them; swallow-tailed at its end.
      for (const [x0, x1, tone] of [[-w, -w + 0.34, GOLD[1]], [-w + 0.34, 0, main], [0, w - 0.34, main], [w - 0.34, w, GOLD[1]]] as const) {
        const low = (x: number): number => y0 + (tip ? (1 - Math.abs(x) / w) * 1.6 : 0);
        cloth.quad([[x0, low(x0), fold(y0)], [x1, low(x1), fold(y0)], [x1, y1, fold(y1)], [x0, y1, fold(y1)]], tone as Tone, [0.92, 0.92, 1, 1]);
      }
    }
    // The arms: a crowned moon, a tower, or a star.
    for (const z of [0.3, -0.3]) {
      const flip = (points: [number, number][]): [number, number][] => (z > 0 ? points : points.map(([x, y]): [number, number] => [-x, y]).reverse());
      if (kind % 3 === 0) plate(gold, flip([...Array.from({ length: 11 }, (_, i): [number, number] => { const a = 0.9 + (i / 10) * (TAU - 1.8); return [Math.cos(a) * 1.15, -3.6 + Math.sin(a) * 1.15]; }), [0.1, -3.6]]), z, 0.04, GOLD[1] as Tone);
      else if (kind % 3 === 1) {
        plate(gold, flip([[-0.8, -4.8], [0.8, -4.8], [0.8, -2.6], [-0.8, -2.6]]), z, 0.04, GOLD[1] as Tone);
        for (const x of [-0.75, 0, 0.75]) plate(gold, flip([[x - 0.24, -2.6], [x + 0.24, -2.6], [x + 0.24, -2], [x - 0.24, -2]]), z, 0.04, GOLD[1] as Tone);
      } else plate(gold, flip(Array.from({ length: 10 }, (_, i): [number, number] => { const a = Math.PI / 2 + (i / 10) * TAU; const r = i % 2 ? 0.52 : 1.25; return [Math.cos(a) * r, -3.5 + Math.sin(a) * r]; })), z, 0.04, GOLD[1] as Tone);
    }
    gold.tube([[-w - 0.5, 0.1, 0], [w + 0.5, 0.1, 0]], 0.13, 7, GOLD[0] as Tone);
    for (const x of [-w - 0.5, w + 0.5]) gold.ball(x, 0.1, 0, 0.27, GOLD[1] as Tone, 8, 6);
  });
}

/** A torch on the wall; the flame is at the origin, the wall behind it. */
export const torch = (assets: Assets): string =>
  forge(assets, 'castle_torch', (bench) => {
    const metal = bench('metal');
    metal.lathe([0, -1.3, 0], [0, 1, 0], [[0, 0.1], [0.5, 0.18], [0.9, 0.42], [1.1, 0.46], [1.12, 0.3], [0.9, 0.001]], 10, IRON[0] as Tone);
    metal.tube([[0, -1, 0], [0, -1.5, -0.6], [0, -1.1, -1.4]], 0.11, 6, IRON[1] as Tone);
    block(metal, 0, -1.7, -1.5, 0.7, 1.3, 0.2, IRON[2] as Tone, 0.05);
    const fire = bench('glow');
    for (const [x, z, tall, k] of [[0, 0, 1.5, 0], [0.2, 0.1, 1, 1], [-0.2, 0.05, 1.1, 1], [0.05, -0.18, 1.2, 2]] as const) fire.tube([[x * 0.7, -0.25, z], [x, tall * 0.3, z], [x * 0.5 + 0.06, tall * 0.7, z], [x * 0.2, tall, z]], (t) => 0.26 * Math.sin(Math.min(1, t + 0.28) * Math.PI) + 0.02, 7, FLAME[k] as Tone);
  });

/** Weapons on a wall: a shield over crossed swords or spears. Faces +Z. */
export function trophy(assets: Assets, kind: number): string {
  return forge(assets, `castle_trophy_${kind}`, (bench) => {
    const m = bench('metal');
    const cloth = bench('cloth');
    for (const side of [-1, 1]) {
      const long = kind % 2 ? 4 : 2.6;
      m.beam([side * long * 0.7, -long * 0.7, 0.1], [-side * long * 0.7, long * 0.7, 0.1], kind % 2 ? 0.16 : 0.26, 0.08, kind % 2 ? (WOOD[1] as Tone) : (STEEL[1] as Tone), 0.02);
      if (kind % 2) m.crystal([-side * long * 0.7, long * 0.7, 0.1], [-side, 1, 0], 1, 0.22, 4, STEEL[1] as Tone, STEEL[1] as Tone);
      else m.beam([side * 1.5, -0.9, 0.16], [side * 0.8, -1.6, 0.16], 0.16, 0.14, GOLD[1] as Tone, 0.02);
    }
    const tone = [RED, CLOTH[2] as Tone, CLOTH[4] as Tone][kind % 3] as Tone;
    const outline: [number, number][] = [[-1.3, 1.3], [-1.3, -0.1], [-0.8, -1.1], [0, -1.7], [0.8, -1.1], [1.3, -0.1], [1.3, 1.3]];
    plate(m, outline.map(([x, y]) => [x * 1.12, y * 1.1]), 0.26, 0.2, GOLD[0] as Tone);
    plate(cloth, outline, 0.32, 0.1, tone);
    plate(m, kind % 3 === 0 ? disc(0, 0.1, 0.56, 16) : kind % 3 === 1 ? [[-0.2, -1.2], [0.2, -1.2], [0.2, 1.2], [-0.2, 1.2]] : [[0, 0.95], [-0.8, -0.5], [0.8, -0.5]], 0.38, 0.06, GOLD[1] as Tone);
  });
}

/** A rack with swords and maces, its back at -Z. */
export const rack = (assets: Assets): string =>
  forge(assets, 'castle_rack', (bench) => {
    const wood = bench('wood');
    const m = bench('metal');
    for (const x of [-2.6, 2.6]) block(wood, x, 0, 0, 0.36, 4, 1, WOOD[2] as Tone, 0.05);
    for (const y of [1, 3]) block(wood, 0, y, 0, 5.4, 0.3, 0.8, WOOD[0] as Tone, 0.05);
    for (let i = 0; i < 7; i++) {
      const x = -2.1 + i * 0.7;
      if (i % 3 === 2) {
        m.tube([[x, 0.3, 0.2], [x, 3.7, 0]], 0.08, 6, WOOD[1] as Tone);
        m.ball(x, 4, 0, 0.36, STEEL[0] as Tone, 9, 7);
        for (let k = 0; k < 6; k++) m.crystal([x, 4, 0], [Math.cos(k * 1.05), 0.2, Math.sin(k * 1.05)], 0.62, 0.1, 4, STEEL[1] as Tone, STEEL[1] as Tone);
      } else {
        m.beam([x, 0.4, 0.2], [x, 3.4, 0.1], 0.26, 0.08, STEEL[1] as Tone, 0.02);
        m.beam([x - 0.4, 3.4, 0.1], [x + 0.4, 3.4, 0.1], 0.13, 0.15, GOLD[1] as Tone, 0.02);
        m.tube([[x, 3.4, 0.1], [x, 4.2, 0.06]], 0.09, 6, IRON[2] as Tone);
        m.ball(x, 4.3, 0.06, 0.15, GOLD[1] as Tone, 7, 5);
      }
    }
  });

/** A long table with candles and goblets, 9 units along X. */
export const banquet = (assets: Assets): string =>
  forge(assets, 'castle_table', (bench) => {
    const wood = bench('wood');
    const cloth = bench('cloth');
    block(wood, 0, 1.9, 0, 9, 0.24, 2.4, WOOD[0] as Tone, 0.06);
    for (const x of [-3.6, 3.6]) block(wood, x, 0, 0, 0.5, 1.9, 1.8, WOOD[2] as Tone, 0.06);
    cloth.board(-4.4, 4.4, [2.16, 2.16], [2.18, 2.18], 0.7, 1.4, RED, 0);
    cloth.board(-4.4, 4.4, [1.2, 1.2], [2.16, 2.16], 1.24, 0.04, RED, 0);
    for (const z of [-2.4, 2.4]) block(wood, 0, 0.9, z, 8.6, 0.2, 0.9, WOOD[1] as Tone, 0.05);
    for (let i = 0; i < 4; i++) {
      const x = -3.3 + i * 2.2;
      cloth.tube([[x, 2.16, 0], [x, 2.9, 0]], 0.09, 6, CREAM);
      bench('glow').ball(x, 3.06, 0, [0.09, 0.18, 0.09], FLAME[0] as Tone, 7, 5);
      for (const z of [-0.8, 0.8]) cloth.lathe([x + 0.8, 2.16, z], [0, 1, 0], [[0, 0.16], [0.05, 0.05], [0.24, 0.05], [0.36, 0.17], [0.6, 0.18]], 9, GOLD[1] as Tone);
      cloth.ball(x + 0.4, 2.34, 0.3, [0.36, 0.18, 0.28], CLOTH[(i * 2 + 6) % 8] as Tone, 9, 6);
    }
  });

/** A cannon that points along +Z. */
export const cannon = (assets: Assets): string =>
  forge(assets, 'castle_cannon', (bench) => {
    const metal = bench('metal');
    const wood = bench('wood');
    const lift: Point = [0, 0.24, 1];
    metal.lathe([0, 1.9, -2.6], lift, [[-0.7, 0.001], [-0.66, 0.3], [-0.2, 0.36], [0, 0.95], [0.4, 1.05], [2.6, 0.86], [5.2, 0.68], [5.4, 0.9], [5.9, 0.9], [6, 0.6], [5.6, 0.46], [5.4, 0.001]], 18, IRON[0] as Tone);
    for (const d of [0.5, 2.5, 4.4]) metal.lathe([0, 1.9 + 0.235 * d, -2.6 + 0.97 * d], lift, [[0, 0.9 - d * 0.06], [0.06, 1.12 - d * 0.07], [0.3, 1.12 - d * 0.07], [0.36, 0.9 - d * 0.06]], 18, GOLD[0] as Tone);
    for (const x of [-1.15, 1.15]) {
      wood.beam([x, 1.3, -3.4], [x, 1.7, 1.4], 0.5, 0.5, WOOD[0] as Tone, 0.06);
      for (const z of [-2.4, 0.9]) {
        wood.lathe([x * 1.25 - 0.18, 0.95, z], [1, 0, 0], [[0, 0.001], [0.001, 0.95], [0.36, 0.95], [0.361, 0.001]], 16, WOOD[2] as Tone);
        metal.lathe([x * 1.25 - 0.22, 0.95, z], [1, 0, 0], [[0, 0.9], [0, 1.02], [0.44, 1.02], [0.44, 0.9]], 16, IRON[1] as Tone);
        metal.ball(x * 1.45, 0.95, z, 0.24, GOLD[0] as Tone, 7, 5);
      }
    }
    for (let i = 0; i < 6; i++) metal.ball(-2.6 + (i % 3) * 0.86, 0.45 + (i > 2 ? 0.74 : 0), -1.8 + (i > 2 ? 0.3 : 0), 0.45, IRON[2] as Tone, 10, 7);
  });

// --------------------------------------------------------------------------- the tournament

/** The fence between two riders, 10 units along Z. */
export const barrier = (assets: Assets): string =>
  forge(assets, 'castle_barrier', (bench) => {
    const wood = bench('wood');
    const cloth = bench('cloth');
    for (const z of [-5, 0]) wood.beam([0, 0, z], [0, 2.4, z], 0.4, 0.4, WOOD[2] as Tone, 0.05);
    wood.beam([0, 2.3, -5], [0, 2.3, 5], 0.34, 0.34, WOOD[0] as Tone, 0.05);
    for (let i = 0; i < 10; i++) {
      const [z0, z1] = [-5 + i, -4 + i];
      cloth.quad([[0.06, 0.5, z1], [0.06, 0.5, z0], [0.06, 2.2, z0], [0.06, 2.2, z1]], i % 2 ? RED : CREAM, 1);
      cloth.quad([[-0.06, 0.5, z0], [-0.06, 0.5, z1], [-0.06, 2.2, z1], [-0.06, 2.2, z0]], i % 2 ? RED : CREAM, 1);
    }
  });

/** Steps for the spectators under a striped roof, 14 units along X, open towards +Z. Heights of the seats: 1.2, 2.7, 4.2. */
export const tribune = (assets: Assets, kind: number): string =>
  forge(assets, `castle_tribune_${kind}`, (bench) => {
    const wood = bench('wood');
    const cloth = bench('cloth');
    const tone = [RED, CLOTH[2] as Tone, CLOTH[3] as Tone][kind % 3] as Tone;
    for (let k = 0; k < 3; k++) for (let i = 0; i < 7; i++) block(wood, -6 + i * 2, k * 1.5, 1.6 - k * 2.2, 1.96, 1.2, 2.2, WOOD[(i + k * 3) % 4] as Tone, 0.05, i);
    cloth.board(-7, 7, [0.1, 0.1], [1.5, 1.5], 2.84, 0.08, tone, 0);
    for (let i = 0; i < 7; i++) plate(cloth, [[-6.9 + i * 2, 1.5], [-6 + i * 2, 0.7], [-5.1 + i * 2, 1.5]], 2.92, 0.04, CREAM);
    for (const x of [-7, 0, 7]) {
      wood.beam([x, 0, 2.8], [x, 8.6, 2.8], 0.34, 0.34, WOOD[1] as Tone, 0.04);
      wood.beam([x, 0, -4], [x, 10.4, -4], 0.34, 0.34, WOOD[1] as Tone, 0.04);
      plate(cloth, [[x + 0.1, 11.4], [x + 0.1, 9.9], [x + 2.2, 10.7]], 2.8, 0.04, tone);
      wood.beam([x, 8.6, 2.8], [x, 11.6, 2.8], 0.12, 0.12, GOLD[1] as Tone, 0.02);
    }
    const n = 14;
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [-7.4 + (14.8 * i) / n, -7.4 + (14.8 * (i + 1)) / n];
      const t = i % 2 ? CREAM : tone;
      cloth.quad([[x0, 8.3, 3.6], [x1, 8.3, 3.6], [x1, 10.6, -4.4], [x0, 10.6, -4.4]], t, [0.9, 0.9, 1, 1]);
      plate(cloth, [[x0, 8.34], [(x0 + x1) / 2, 7.5], [x1, 8.34]], 3.62, 0.03, t);
    }
  });

/** A pole with pennants, standing at the origin. */
export function flagpole(assets: Assets, kind: number): string {
  return forge(assets, `castle_flagpole_${kind}`, (bench) => {
    const wood = bench('wood');
    const cloth = bench('cloth');
    wood.lathe([0, 0, 0], [0, 1, 0], [[0, 0.3], [15, 0.2]], 8, (t) => (Math.floor(t * 12) % 2 ? CREAM : RED));
    bench('gold').ball(0, 15.3, 0, 0.5, GOLD[1] as Tone, 10, 7);
    const tone = [RED, CLOTH[2] as Tone, CLOTH[3] as Tone, CLOTH[4] as Tone][kind % 4] as Tone;
    const wave = (x: number): number => Math.sin(x * 1.1 + kind) * 0.35 * Math.min(1, x);
    for (let i = 0; i < 6; i++) {
      const [x0, x1] = [0.15 + i * 0.95, 0.15 + (i + 1) * 0.95];
      const [h0, h1] = [1.5 * (1 - i / 7.5), 1.5 * (1 - (i + 1) / 7.5)];
      cloth.quad([[x0, 13.2 - h0, wave(x0)], [x1, 13.2 - h1, wave(x1)], [x1, 13.2 + h1, wave(x1)], [x0, 13.2 + h0, wave(x0)]], i % 2 ? CREAM : tone, 1);
    }
  });
}

// -------------------------------------------------------------------------------- obstacles

/** A needle of rock that rises out of the clouds, with grass on its top. */
export function needle(bench: Bench, e: Entity, foot: number): void {
  const rock = bench('rock');
  const top = e.high;
  const tall = top - foot;
  const seed = e.id * 0.71;
  const n = 26;
  rock.lathe([0, foot, 0], [0, 1, 0], Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const t = i / n;
    const d = tall * (1 - t);
    // As thick as what hurts up here, wider in the depth.
    return [tall * t, i === n ? 0.001 : e.radius * (0.92 + Math.max(0, d - 13) * 0.07) * Math.min(1, 0.5 + d * 0.6)];
  }), 16, (t) => mixed.copy(ROCK[0] as Tone).lerp(ROCK[1] as Tone, t), (t, a) => 1 + 0.34 * (noise3(Math.cos(a) * 1.7 + seed, Math.sin(a) * 1.7, t * 9) - 0.5));
  const leaf = bench('petal');
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + seed;
    const r = e.radius * 0.5 * Math.sqrt(i / 9);
    leaf.ball(Math.cos(a) * r, top - 0.25, Math.sin(a) * r, [0.7, 0.4, 0.7], MOSS[i % 3] as Tone, 7, 5);
  }
}
const ROCK = tones('#5c5a88', '#a49cc4');
const MOSS = tones('#5a8a5c', '#7aa466', '#4a7458');

/** A bridge of stone between two towers, with teeth on top. */
export function archway(bench: Bench, e: Entity, width: number): void {
  const stone = bench('stone');
  const r = e.radius;
  const long = width + 11;
  const n = Math.round(long / 1.6);
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [-long + (2 * long * i) / n, -long + (2 * long * (i + 1)) / n];
    stone.board(x0 + 0.02, x1 - 0.02, [-r, -r], [r * 0.45, r * 0.45], 1.9, 3.8, ASHLAR[(i * 7) % 3] as Tone, 0.06, i);
    if (i % 2 === 0) block(stone, (x0 + x1) / 2, r * 0.4, 1.4, x1 - x0, r * 0.6, 0.9, ASHLAR[0] as Tone, 0.06, i);
    if (i % 2 === 0) block(stone, (x0 + x1) / 2, r * 0.4, -1.4, x1 - x0, r * 0.6, 0.9, ASHLAR[1] as Tone, 0.06, i);
  }
  block(stone, 0, -r - 0.02, 0, long * 2, 0.34, 4.3, ASHLAR[2] as Tone, 0.05);
  // A cloth with the arms of the castle, no longer than what hurts.
  for (const x of [-7.5, 0, 7.5]) plate(bench('cloth'), [[x - 1.2, r * 0.4], [x - 1.2, -r * 0.7], [x, -r], [x + 1.2, -r * 0.7], [x + 1.2, r * 0.4]], 2, 0.05, x ? RED : (CLOTH[3] as Tone));
}

/** A mast with ribbons wound around it, from the depth up to the sky. */
export function mast(bench: Bench, e: Entity, foot: number): void {
  const wood = bench('wood');
  const r = e.radius;
  const [low, high] = [foot, 17];
  const n = 36;
  wood.lathe([0, low, 0], [0, 1, 0], Array.from({ length: n + 1 }, (_, i): [number, number] => [((high - low) * i) / n, r * 0.82]), 14, (_t, i) => (Math.floor(i / 3) % 2 ? CREAM : RED));
  const gold = bench('gold');
  for (let y = low + 3; y < high; y += 6.4) gold.lathe([0, y, 0], [0, 1, 0], [[0, r * 0.8], [0.08, r * 1], [0.6, r * 1], [0.68, r * 0.8]], 16, GOLD[1] as Tone);
  gold.ball(0, high + 0.7, 0, r * 1.1, GOLD[1] as Tone, 14, 10);
  const cloth = bench('cloth');
  const tone = CLOTH[[0, 2, 3][e.id % 3] as number] as Tone;
  for (let i = 0; i < 7; i++) {
    const [x0, x1] = [r * 0.8 + i * 1.15, r * 0.8 + (i + 1) * 1.15];
    const z = (x: number): number => Math.sin(x * 0.9) * 0.5;
    cloth.quad([[x0, 11.6 + i * 0.3, z(x0)], [x1, 11.9 + i * 0.3, z(x1)], [x1, 15 - i * 0.24, z(x1)], [x0, 15.2 - i * 0.24, z(x0)]], i % 2 ? tone : CREAM, 1);
  }
}

/** A round pillar from the floor to the vault. */
export function pillar(bench: Bench, r: number, floor: number, top: number): void {
  const stone = bench('stone');
  const tall = top - floor;
  block(stone, 0, floor, 0, r * 2.5, 1.2, r * 2.5, ASHLAR[1] as Tone, 0.18);
  stone.lathe([0, floor + 1.1, 0], [0, 1, 0], [[0, r * 1.12], [0.3, r * 1.16], [0.7, r * 0.94], [tall - 5, r * 0.94], [tall - 4.6, r * 1.12], [tall - 3.4, r * 1.5], [tall - 1.1, r * 2.2]], 20, (_t, i) => ASHLAR[[2, 2, 0, 0, 2, 2, 1][i] ?? 0] as Tone, (_t, a) => 1 + 0.035 * Math.cos(a * 12));
  const gold = bench('gold');
  for (const y of [-2.6, 3.2]) gold.lathe([0, y, 0], [0, 1, 0], [[0, r * 0.93], [0.06, r * 1.03], [0.44, r * 1.03], [0.5, r * 0.93]], 20, GOLD[0] as Tone);
}

/** A piece of the vault that has come down: blocks on top of each other, up to `top`. */
export function rubble(bench: Bench, r: number, floor: number, top: number, seed: number): void {
  const stone = bench('stone');
  const n = Math.max(2, Math.round((top - floor) / 2.6));
  const tall = (top - floor) / n;
  for (let i = 0; i < n; i++) {
    const w = r * (1.9 + ((i * 7 + seed) % 3) * 0.05);
    const turn = Math.sin(i * 2.3 + seed) * 0.16 * r;
    block(stone, turn * 0.3, floor + i * tall, 0, w, tall - 0.05, w, ASHLAR[(i + seed) % 4] as Tone, 0.26, i * 3 + seed);
  }
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + seed;
    stone.crystal([Math.cos(a) * r * 1.35, floor, Math.sin(a) * r * 1.35], [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 1.6 + (i % 3) * 0.5, 0.7, 6, ASHLAR[3] as Tone, ASHLAR[0] as Tone);
  }
}

/** Garlands of little flags for the tournament. */
export const pennants = (assets: Assets, half: number): string =>
  forge(assets, `castle_pennants_${Math.round(half)}`, (bench) => {
    const cloth = bench('cloth');
    const line = sag([-half, 0, 0], [half, 0, 0], 2.4, 48);
    cloth.tube(line, 0.05, 4, new THREE.Color('#d8c49a'));
    for (let i = 1; i < 48; i++) {
      const [x, y] = line[i] as Point;
      plate(cloth, [[x - 0.45, y], [x, y - 1.3], [x + 0.45, y]], 0.03, 0.03, CLOTH[(i * 3) % 8] as Tone);
    }
  });
