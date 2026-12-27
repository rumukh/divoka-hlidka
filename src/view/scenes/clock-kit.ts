import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import type { Entity } from '../../game/types';
import type { Assets } from '../assets';
import { Mesher, type Point, type Tone, tones } from '../mesher';
import { materialName, surface } from '../surface';
import { type Bench, block, build, circle, disc, forge, GOLD, IRON, plate, slab, STONE, WOOD } from './town-kit';

/** Parts of the great clock: dials, wheels, frames of the halls, hammers and weights. */

const TAU = Math.PI * 2;
export const BRASS = tones('#c9963c', '#e3b654', '#a8742c', '#b98a4a');
export const COPPER = tones('#b8683c', '#d08a58', '#94502e');
const STEEL = tones('#6a7890', '#93a2b8', '#465268');
const INK = new THREE.Color('#2a2236');
const NUMERALS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'] as const;

/** Roman numerals made of bars. `at`: the place of a point of the text, u to the right and v up, 1 = its height. */
export function roman(m: Mesher, n: number, at: (u: number, v: number) => Point, tone: Tone, thick = 0.14, deep = 0.12): void {
  const wide = { I: 0.34, V: 0.8, X: 0.8 } as const;
  const letters = [...(NUMERALS[n] as string)] as (keyof typeof wide)[];
  const gap = 0.07;
  let u = -(letters.reduce((sum, c) => sum + wide[c], 0) + gap * (letters.length - 1)) / 2;
  for (const c of letters) {
    const w = wide[c];
    const bar = (a: number, b: number, p: number, q: number): void => m.beam(at(u + a * w, b), at(u + p * w, q), thick, deep, tone, 0.01);
    if (c === 'I') bar(0.5, -0.5, 0.5, 0.5);
    else if (c === 'V') {
      bar(0.1, 0.5, 0.5, -0.5);
      bar(0.9, 0.5, 0.5, -0.5);
    } else {
      bar(0.1, 0.5, 0.9, -0.5);
      bar(0.9, 0.5, 0.1, -0.5);
    }
    u += w + gap;
  }
}

/**
 * The glowing ring of a great dial, facing +Z. `back`: seen from inside the clock, so that the numerals
 * are the wrong way round.
 */
export function dialRing(bench: Bench, inner: number, outer: number, back = false, light = 0.62, size = (outer - inner) * 0.4, middle = inner + (outer - inner) * 0.47): void {
  const glass = bench('window');
  const gold = bench('gold');
  const ink = bench('cloth');
  const n = 60;
  const at = (a: number, r: number, z = 0): Point => [Math.sin(a) * r * (back ? -1 : 1), Math.cos(a) * r, z];
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
    const corners = back ? ([at(a, inner), at(a, outer), at(b, outer), at(b, inner)] as const) : ([at(b, inner), at(b, outer), at(a, outer), at(a, inner)] as const);
    glass.quad(corners, i % 5 === 0 || i % 5 === 4 ? GLASS[1] as Tone : GLASS[0] as Tone, [light * 0.8, light * 1.12, light * 1.12, light * 0.8]);
    // The minutes along the edge.
    const major = i % 5 === 0;
    ink.beam(at(a, outer - (major ? 1.7 : 1.1), 0.12), at(a, outer - 0.35, 0.12), major ? 0.36 : 0.16, 0.1, INK, 0.01);
  }
  for (let k = 1; k <= 12; k++) {
    const a = (k / 12) * TAU;
    // The feet of the numerals point to the middle.
    roman(ink, k, (u, v) => { const r = middle + v * size; const w = u * size; const side = back ? -1 : 1; return [side * (Math.sin(a) * r + Math.cos(a) * w), Math.cos(a) * r - Math.sin(a) * w, 0.12]; }, INK, size * 0.15);
  }
  for (const [r, thick] of [[inner, 0.62], [outer, 0.7], [outer - 2.1, 0.12]] as const) gold.tube(circle(0, 0, r, 64, 0.1), thick, 7, BRASS[1] as Tone, { closed: true });
  for (let i = 0; i < 24; i++) {
    const [x, y] = at((i / 24) * TAU, outer + 0.2);
    gold.ball(x, y, 0.62, 0.34, GOLD[1] as Tone, 7, 5);
  }
}
const GLASS = tones('#ffd890', '#ffcb74');

/** A hand that starts at the inner ring of a dial. */
export function pointer(bench: Bench, from: number, to: number, wide: number, z: number): void {
  const m = bench('cloth');
  const gold = bench('gold');
  const neck = from + (to - from) * 0.55;
  plate(m, [[-wide * 0.35, from], [wide * 0.35, from], [wide * 0.26, neck], [wide, neck + (to - neck) * 0.3], [0, to], [-wide, neck + (to - neck) * 0.3], [-wide * 0.26, neck]], z, 0.3, INK);
  gold.ball(0, from, z, wide * 0.6, BRASS[1] as Tone, 10, 7);
  gold.tube([[-wide * 0.2, from, z + 0.1], [-wide * 0.18, neck, z + 0.1]], 0.1, 5, BRASS[1] as Tone);
}

// ------------------------------------------------------------------------------ the tower

/** Radius of the ring dials: the hole in the middle, and the edge. */
export const DIAL = { hole: 12.4, edge: 21 };

/** The front of the tower around the hole for the dial, facing +Z. The way leads through its middle. */
export function towerFront(bench: Bench, foot: number): void {
  const stone = bench('stone');
  const roof = bench('roof');
  const gold = bench('gold');
  const glass = bench('window');
  const [half, low, high] = [31, -34, 31];
  const r = DIAL.edge + 0.6;
  const out = (a: number): Point => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const k = Math.min(half / Math.max(1e-6, Math.abs(c)), (s > 0 ? high : -low) / Math.max(1e-6, Math.abs(s)));
    return [c * k, s * k, 0];
  };
  const n = 72;
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
    const p = (t: number): Point => [Math.cos(t) * r, Math.sin(t) * r, 0];
    stone.quad([p(a), out(a), out(b), p(b)], WALL, [0.82, 1, 1, 0.82]);
  }
  for (let y = low; y > foot; y -= 13) {
    const y0 = Math.max(foot, y - 13);
    for (let k = 0; k < 4; k++) {
      const [x0, x1] = [-half + (k * half) / 2, -half + ((k + 1) * half) / 2];
      const shade = 1 - (0.5 * (y - low)) / (foot - low);
      stone.quad([[x0, y0, 0], [x1, y0, 0], [x1, y, 0], [x0, y, 0]], WALL, [shade * 0.9, shade * 0.9, shade, shade]);
      if (y < low - 8 && y > foot + 14) {
        const x = (x0 + x1) / 2;
        const arch = (w: number, tall: number): [number, number][] => [[x - w, y - 10], [x + w, y - 10], ...Array.from({ length: 7 }, (_, i): [number, number] => [x + Math.cos((i / 6) * Math.PI) * w, y - 10 + tall + Math.sin((i / 6) * Math.PI) * w])];
        plate(stone, arch(2.3, 5), 0.5, 0.5, STONE[2] as Tone);
        plate(glass, arch(1.5, 5), 0.62, 0.1, (k + Math.round(y)) % 3 ? WARM : COLD);
      }
    }
  }
  for (const side of [-1, 1]) {
    for (let y = high; y > foot; y -= 13) {
      const y0 = Math.max(foot, y - 13);
      for (let k = 0; k < 4; k++) {
        const [z0, z1] = [-k * 12, -(k + 1) * 12];
        const corners = side > 0 ? ([[half, y0, z0], [half, y0, z1], [half, y, z1], [half, y, z0]] as const) : ([[-half, y0, z1], [-half, y0, z0], [-half, y, z0], [-half, y, z1]] as const);
        stone.quad(corners as unknown as [Point, Point, Point, Point], WALL, 0.8);
      }
    }
    // Round towers at the corners.
    stone.lathe([side * 32, foot, 0.5], [0, 1, 0], [[0, 5.6], [-foot - 40, 4.8], [-foot + 22, 4.6], [-foot + 23, 5.8], [-foot + 27, 5.8], [-foot + 28, 5]], 18, (t) => mixed.copy(WALL).multiplyScalar(0.6 + 0.5 * t));
    roof.lathe([side * 32, 27.6, 0.5], [0, 1, 0], [[0, 6.6], [6, 4.2], [24, 0.1]], 18, TILES);
    gold.ball(side * 32, 52.6, 0.5, 0.9, GOLD[1] as Tone, 10, 8);
    for (let k = 0; k < 7; k++) plate(glass, disc(side * 32, 18 - k * 15, 0.9, 12), 5.6, 0.1, k % 3 === 1 ? COLD : WARM);
    for (let y = high - 6; y > foot + 6; y -= 17) stone.lathe([side * 32, y, 0.5], [0, 1, 0], [[0, 5], [0.3, 5.5], [1.2, 5.5], [1.5, 5]], 18, STONE[2] as Tone);
  }
  // Around the dial.
  const count = 40;
  for (let i = 0; i < count; i++) {
    const [a, b] = [(i / count) * TAU, ((i + 1) / count) * TAU];
    const q = r + 1;
    stone.beam([Math.cos(a) * q, Math.sin(a) * q, 0.4], [Math.cos(b) * q, Math.sin(b) * q, 0.4], 2.3, 2.6, STONE[i % 2 ? 0 : 2] as Tone, 0.16, i);
  }
  for (const [x, y] of [[-24.5, 24], [24.5, 24], [-24.5, -26], [24.5, -26]] as const) {
    plate(gold, Array.from({ length: 16 }, (_, i): [number, number] => { const a = Math.PI / 2 + (i / 16) * TAU; const w = i % 2 ? 1.5 : i % 4 ? 2.6 : 3.6; return [x + Math.cos(a) * w, y + Math.sin(a) * w]; }), 0.4, 0.4, BRASS[1] as Tone);
  }
  // Cornice and the great roof with its little tower.
  block(stone, 0, high, -10, half * 2 + 4, 2.6, 28, STONE[2] as Tone, 0.3);
  for (let i = 0; i < 18; i++) block(stone, -half + 1.7 + i * 3.45, high - 1.7, 1.2, 1.5, 1.8, 2.6, STONE[0] as Tone, 0.12);
  const [e, y0, y1, w] = [half + 2.6, high + 2.4, high + 44, 9];
  roof.quad([[-e, y0, 4], [e, y0, 4], [w, y1, -20], [-w, y1, -20]], TILES, [0.86, 0.86, 1.1, 1.1]);
  roof.quad([[e, y0, 4], [e, y0, -44], [w, y1, -21], [w, y1, -20]], TILES, 0.9);
  roof.quad([[-e, y0, -44], [-e, y0, 4], [-w, y1, -20], [-w, y1, -21]], TILES, 0.9);
  for (const x of [-14, 0, 14]) {
    block(stone, x, high + 6, 0.5, 5, 6, 5, WALL, 0.2);
    plate(glass, [[x - 1.3, high + 7], [x + 1.3, high + 7], ...Array.from({ length: 5 }, (_, i): [number, number] => [x + Math.cos((i / 4) * Math.PI) * 1.3, high + 9.6 + Math.sin((i / 4) * Math.PI) * 1.3])], 3.1, 0.1, WARM);
    roof.quad([[x - 3.2, high + 11.8, 3.6], [x, high + 15.6, 3.6], [x, high + 15.6, -8], [x - 3.2, high + 11.8, -4]], TILES, 1);
    roof.quad([[x, high + 15.6, 3.6], [x + 3.2, high + 11.8, 3.6], [x + 3.2, high + 11.8, -4], [x, high + 15.6, -8]], TILES, 1);
    plate(stone, [[x - 2.6, high + 11.9], [x + 2.6, high + 11.9], [x, high + 15]], 3, 0.2, WALL);
  }
  block(stone, 0, y1 - 2, -20.5, 14, 9, 9, WALL, 0.3);
  for (const x of [-4, 0, 4]) plate(glass, [[x - 1.1, y1], [x + 1.1, y1], ...Array.from({ length: 5 }, (_, i): [number, number] => [x + Math.cos((i / 4) * Math.PI) * 1.1, y1 + 3.6 + Math.sin((i / 4) * Math.PI) * 1.1])], -15.9, 0.1, WARM);
  roof.lathe([0, y1 + 6.6, -20.5], [0, 1, 0], [[0, 10.5], [7, 6], [26, 0.1]], 4, TILES);
  gold.tube([[0, y1 + 32, -20.5], [0, y1 + 40, -20.5]], 0.3, 6, GOLD[1] as Tone);
  gold.ball(0, y1 + 34, -20.5, 1.3, GOLD[1] as Tone, 12, 8);
}
const WALLS = tones('#b6b0cc', '#9c96b8', '#cfc8de');
const WALL = new THREE.Color('#c0a8a8');
const TILES = new THREE.Color('#a85c50');
const WARM = new THREE.Color('#ffae4a');
const COLD = new THREE.Color('#223262');
const mixed = new THREE.Color();

/** One of the twelve leaves that close the hole of the last dial. Its hinge is at the origin, it points down. */
export function leaf(bench: Bench): void {
  const r = DIAL.hole;
  const a = Math.PI / 12;
  const [x, y] = [Math.sin(a) * r, r - Math.cos(a) * r];
  plate(bench('window'), [[-x, -y], [0, -r + 0.3], [x, -y], [0, 0]], 0, 0.12, GLASS[0] as Tone, 0.62);
  bench('gold').tube([[-x, -y, 0.1], [0, -r + 0.3, 0.1], [x, -y, 0.1]], 0.22, 6, BRASS[1] as Tone);
}

// -------------------------------------------------------------------------------- halls

/**
 * A wall across the way between two halls, with a wide opening in the middle. It fills everything around,
 * as far as the walls of both halls reach.
 */
export function bulkhead(bench: Bench, wide: number, tall: number, reach: { side: number; up: number; down: number }, round: boolean, masonry = false): void {
  const wall = bench(masonry ? 'stone' : 'wood');
  const tone = (i: number): Tone => WOOD[i % 3 ? 2 : 0] as Tone;
  const gold = bench('gold');
  const metal = bench('metal');
  const n = 48;
  const inner = (a: number, k = 1, z = 0): Point => {
    if (round) return [Math.cos(a) * wide * k, Math.sin(a) * wide * k, z];
    // Between an ellipse and a rectangle.
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [Math.sign(c) * Math.abs(c) ** 0.55 * wide * k, Math.sign(s) * Math.abs(s) ** 0.55 * tall * k, z];
  };
  const outer = (a: number, z: number): Point => {
    const [x, y] = inner(a);
    const k = Math.min(reach.side / Math.max(1e-6, Math.abs(x)), (y > 0 ? reach.up : reach.down) / Math.max(1e-6, Math.abs(y)));
    return [x * k, y * k, z];
  };
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
    const front = [inner(a, 1, 0.7), outer(a, 0.7), outer(b, 0.7), inner(b, 1, 0.7)] as const;
    const back = [outer(a, -0.7), inner(a, 1, -0.7), inner(b, 1, -0.7), outer(b, -0.7)] as const;
    if (masonry) {
      slab(wall, front, WALLS[0] as Tone, [1, 0.8, 0.8, 1]);
      slab(wall, back, WALLS[0] as Tone, [0.8, 1, 1, 0.8], true);
      // Stones around the opening.
      wall.beam(inner(a, 1.06), inner(b, 1.06), 1.7, 2.8, WALLS[i % 2 ? 0 : 2] as Tone, 0.12, i);
      continue;
    }
    wall.quad(front, tone(i), [1, 0.7, 0.7, 1]);
    wall.quad(back, tone(i), [0.7, 1, 1, 0.7]);
    metal.quad([inner(b, 1, 0.9), inner(b, 1, -0.9), inner(a, 1, -0.9), inner(a, 1, 0.9)], BRASS[2] as Tone, 0.9);
    if (i % 2 === 0) for (const z of [1, -1]) gold.ball(...(inner(a, 1.075, z) as [number, number, number]), 0.3, GOLD[1] as Tone, 7, 5);
  }
  if (masonry) return;
  for (const z of [0.9, -0.9]) {
    gold.tube(Array.from({ length: n }, (_, i): Point => inner((i / n) * TAU, 1.02, z)), 0.42, 7, BRASS[1] as Tone, { closed: true });
    metal.tube(Array.from({ length: n }, (_, i): Point => inner((i / n) * TAU, 1.15, z)), 0.26, 6, BRASS[0] as Tone, { closed: true });
  }
}

/** The frame that carries the hall of the wheels. `half`, `floor` and `top` are the size of the hall. */
export function worksFrame(assets: Assets, half: number, floor: number, top: number): string {
  return forge(assets, `works_frame_${half}`, (bench) => {
    const metal = bench('metal');
    const wood = bench('wood');
    for (const side of [-1, 1]) {
      wood.beam([side * (half - 0.7), floor, 0], [side * (half - 0.7), top - 3.4, 0], 1.5, 1.7, WOOD[2] as Tone, 0.12);
      for (let y = floor + 0.8; y < top - 4; y += 5.2) {
        block(metal, side * (half - 0.7), y, 0, 1.8, 0.7, 2, BRASS[0] as Tone, 0.08);
        for (const dx of [-0.6, 0.6]) metal.ball(side * (half - 0.7) + dx, y + 0.35, 1.02, 0.16, BRASS[1] as Tone, 6, 4);
      }
      // A quarter wheel in the corner under the roof.
      const [cx, cy] = [side * (half - 1.4), top - 3.6];
      const arc = (r: number): Point[] => Array.from({ length: 9 }, (_, i): Point => { const a = (i / 8) * (Math.PI / 2); return [cx - side * Math.cos(a) * r, cy - Math.sin(a) * r, 0]; });
      metal.tube(arc(5.6), 0.34, 7, BRASS[1] as Tone);
      metal.tube(arc(3.2), 0.24, 6, BRASS[2] as Tone);
      for (const a of [0.35, 0.8, 1.25]) metal.beam([cx, cy, 0], [cx - side * Math.cos(a) * 5.6, cy - Math.sin(a) * 5.6, 0], 0.26, 0.26, BRASS[0] as Tone, 0.03);
      wood.beam([side * (half - 0.4), top - 3.6, 0], [side * half * 0.5, top - 0.2, 0], 1.2, 1.4, WOOD[0] as Tone, 0.1);
    }
    wood.beam([-half * 0.52, top - 0.3, 0], [half * 0.52, top - 0.3, 0], 1.2, 1.4, WOOD[0] as Tone, 0.1);
    metal.beam([-half * 0.96, top - 3.6, 0], [half * 0.96, top - 3.6, 0], 0.5, 0.5, BRASS[2] as Tone, 0.06);
  });
}

/** A lamp of brass on a bracket; its light is at the origin, its wall behind it. */
export const brassLamp = (assets: Assets): string =>
  forge(assets, 'brass_lamp', (bench) => {
    const metal = bench('metal');
    bench('glow').ball(0, 0, 0, [0.5, 0.62, 0.5], new THREE.Color('#ffb45a'), 12, 9);
    metal.lathe([0, 0.56, 0], [0, 1, 0], [[0, 0.56], [0.16, 0.6], [0.5, 0.26], [0.8, 0.1], [0.82, 0.001]], 12, BRASS[1] as Tone);
    metal.lathe([0, -0.62, 0], [0, -1, 0], [[0, 0.4], [0.14, 0.42], [0.34, 0.12], [0.6, 0.001]], 12, BRASS[1] as Tone);
    metal.tube([[0, 1.2, 0], [0, 1.6, -0.7], [0, 1.2, -1.5], [0, 0.2, -1.8]], 0.12, 6, BRASS[0] as Tone);
    metal.lathe([0, 0.2, -2], [0, 0, 1], [[0, 0.001], [0.001, 0.55], [0.24, 0.5], [0.25, 0.001]], 12, BRASS[2] as Tone);
  });

/** A walkway of planks along a wall, `long` along the way, on brackets, with a rail. Its wall is at -Z. */
export const walkway = (assets: Assets, long: number): string =>
  forge(assets, `walkway_${long}`, (bench) => {
    const wood = bench('wood');
    const n = Math.round(long / 1.1);
    for (let i = 0; i < n; i++) block(wood, -long / 2 + ((i + 0.5) * long) / n, -0.24, 1.5, long / n - 0.06, 0.24, 3.2, WOOD[(i * 3) % 4] as Tone, 0.03, i);
    for (const x of [-long / 2 + 0.3, 0]) {
      wood.beam([x, -3.2, 0.1], [x, -0.4, 2.9], 0.4, 0.4, WOOD[2] as Tone, 0.04);
      wood.beam([x, -0.4, 0], [x, -0.4, 3.1], 0.4, 0.4, WOOD[2] as Tone, 0.04);
      block(wood, x, 0, 2.95, 0.26, 2.3, 0.26, WOOD[2] as Tone, 0.03);
    }
    for (const y of [1.2, 2.2]) wood.beam([-long / 2, y, 2.95], [long / 2, y, 2.95], 0.2, 0.2, WOOD[1] as Tone, 0.03);
  });

/** Links of a chain from `top` down to `low`. */
export function chain(m: Mesher, x: number, z: number, low: number, top: number, size: number, tone: Tone): void {
  const step = size * 1.5;
  let k = 0;
  for (let y = top; y > low; y -= step, k++) {
    const link = Array.from({ length: 8 }, (_, i): Point => {
      const a = (i / 8) * TAU;
      const w = Math.cos(a) * size * 0.5;
      const h = Math.sin(a) * size;
      return k % 2 ? [x + w, y - size + h, z] : [x, y - size + h, z + w];
    });
    m.tube(link, size * 0.17, 5, tone, { closed: true });
  }
}

/** A weight of brass: its lower end `r * 0.95` below the origin. */
export function weight(bench: Bench, r: number, rope = 0): void {
  const gold = bench('gold');
  const metal = bench('metal');
  gold.lathe([0, -r * 0.95, 0], [0, 1, 0], [[0, 0.001], [0.001, r * 0.8], [r * 0.2, r], [r * 0.34, r * 0.86], [r * 1.5, r * 0.86], [r * 1.64, r], [r * 1.9, r * 0.7], [r * 2.3, r * 0.24], [r * 2.31, 0.001]], 22, (_t, i) => BRASS[[2, 1, 1, 0, 0, 1, 1, 0, 0][i] ?? 0] as Tone);
  for (let k = 0; k < 3; k++) metal.lathe([0, -r * 0.4 + k * r * 0.42, 0], [0, 1, 0], [[0, r * 0.88], [r * 0.08, r * 0.92], [r * 0.16, r * 0.88]], 22, BRASS[2] as Tone);
  plate(metal, Array.from({ length: 10 }, (_, i): [number, number] => { const a = Math.PI / 2 + (i / 10) * TAU; const w = (i % 2 ? 0.2 : 0.46) * r; return [Math.cos(a) * w, r * 0.1 + Math.sin(a) * w]; }), r * 0.9, 0.1, GOLD[1] as Tone);
  metal.tube(circle(0, r * 1.62, r * 0.26, 12), r * 0.09, 6, IRON[1] as Tone, { closed: true });
  if (rope > 0) chain(metal, 0, 0, r * 1.7, r * 1.7 + rope, 0.5, BRASS[2] as Tone);
}

/** A long weight that has come down: it stands on the floor and reaches up to `top`. */
export function pillarWeight(bench: Bench, r: number, floor: number, top: number): void {
  const gold = bench('gold');
  const metal = bench('metal');
  const tall = top - floor;
  gold.lathe([0, floor, 0], [0, 1, 0], [[0, r * 1.16], [0.5, r * 1.2], [0.8, r * 0.94], [tall - 1.9, r * 0.94], [tall - 1.6, r * 1.08], [tall - 1, r * 1.08], [tall - 0.7, r * 0.7], [tall - 0.05, r * 0.5], [tall, 0.001]], 22, (_t, i) => BRASS[[2, 1, 0, 0, 1, 1, 2, 1, 1][i] ?? 0] as Tone);
  for (let y = floor + 2.2; y < top - 2.4; y += 2.3) metal.lathe([0, y, 0], [0, 1, 0], [[0, r * 0.92], [0.08, r * 1.01], [0.5, r * 1.01], [0.58, r * 0.92]], 22, BRASS[2] as Tone);
  plate(metal, Array.from({ length: 10 }, (_, i): [number, number] => { const a = Math.PI / 2 + (i / 10) * TAU; const w = (i % 2 ? 0.2 : 0.46) * r; return [Math.cos(a) * w, top - 3.6 + Math.sin(a) * w]; }), r * 1, 0.12, GOLD[1] as Tone);
  metal.tube(circle(0, top - 0.1, r * 0.3, 12), r * 0.1, 6, IRON[1] as Tone, { closed: true });
}

/** A pendulum that hangs straight down: from its axle at `top` to its disc, that ends at `low`. As wide as what hurts. */
export function pendulum(bench: Bench, low: number, top: number, r: number): void {
  const gold = bench('gold');
  const metal = bench('metal');
  const y = low + r * 1.12;
  gold.lathe([0, y, -0.5], [0, 0, 1], [[-0.2, 0.001], [0, r * 1.1], [0.34, r * 1.3], [0.7, r * 1.3], [1, r * 1.1], [1.2, r * 0.5], [1.24, 0.001]], 34, (_t, i) => BRASS[[2, 0, 1, 1, 0, 1, 1][i] ?? 0] as Tone);
  plate(metal, Array.from({ length: 16 }, (_, i): [number, number] => { const a = Math.PI / 2 + (i / 16) * TAU; const w = (i % 2 ? 0.42 : i % 4 ? 0.62 : 0.9) * r; return [Math.cos(a) * w, y + Math.sin(a) * w]; }), 0.86, 0.1, GOLD[1] as Tone);
  for (const x of [-r * 0.5, r * 0.5]) metal.beam([x, y + r, 0], [x, top, 0], 0.32, 0.32, STEEL[1] as Tone, 0.04);
  metal.beam([0, y + r, 0], [0, top, 0], 0.4, 0.3, BRASS[0] as Tone, 0.04);
  for (let k = y + r + 1.4; k < top; k += 2.6) block(metal, 0, k, 0, r * 1.24, 0.34, 0.5, BRASS[1] as Tone, 0.04);
  gold.lathe([0, top, -0.8], [0, 0, 1], [[0, 0.001], [0.001, 0.9], [1.6, 0.9], [1.601, 0.001]], 16, BRASS[1] as Tone);
}

/**
 * A hammer that comes down, or a piston that comes up. The free end lies exactly where it hurts, and is
 * marked with a light band.
 */
export function hammer(bench: Bench, e: Entity, roof: number): void {
  const metal = bench('metal');
  const gold = bench('gold');
  const r = e.radius;
  const down = e.low > -50;
  const end = down ? e.low : e.high;
  const way = down ? 1 : -1;
  const tall = 3.3;
  // The head: a block with a rounded face, and bands.
  metal.lathe([0, end, 0], [0, way, 0], [[0, 0.001], [0.001, r * 0.8], [0.35, r * 0.98], [tall - 0.5, r * 0.98], [tall, r * 0.72], [tall + 0.01, 0.001]], 8, (_t, i) => STEEL[i < 2 ? 1 : 0] as Tone);
  for (const y of [0.55, tall - 0.75]) gold.lathe([0, end + way * y, 0], [0, way, 0], [[0, r * 0.97], [0.04, r * 1.05], [0.42, r * 1.05], [0.46, r * 0.97]], 8, BRASS[1] as Tone);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    gold.ball(Math.cos(a) * r * 0.95, end + way * tall * 0.5, Math.sin(a) * r * 0.95, 0.2, BRASS[1] as Tone, 6, 5);
  }
  // Its rod goes on out of the picture.
  metal.lathe([0, end + way * tall, 0], [0, way, 0], [[-0.1, r * 0.42], [roof, r * 0.42]], 12, STEEL[0] as Tone);
  for (let y = tall + 1.4; y < roof - 1; y += 3.4) gold.lathe([0, end + way * y, 0], [0, way, 0], [[0, r * 0.41], [0.05, r * 0.56], [0.7, r * 0.56], [0.75, r * 0.41]], 12, BRASS[0] as Tone);
}

/** A disc with a numeral that hangs between two pillars. `lit`: the glass alone, or everything else. */
export function medal(bench: Bench, n: number, lit: boolean): void {
  if (lit) {
    plate(bench('glow'), disc(0, 0, 2.3, 26), 0.1, 0.05, WHITE);
    return;
  }
  const gold = bench('gold');
  gold.tube(circle(0, 0, 2.45, 30, 0.08), 0.26, 7, BRASS[1] as Tone, { closed: true });
  for (let i = 0; i < 12; i++) gold.ball(Math.cos((i / 12) * TAU) * 2.8, Math.sin((i / 12) * TAU) * 2.8, 0.08, 0.17, GOLD[1] as Tone, 6, 5);
  for (const x of [-1.5, 1.5]) gold.tube([[x, 2, 0], [x * 0.8, 5, 0]], 0.08, 5, BRASS[2] as Tone);
  roman(bench('cloth'), n, (u, v) => [u * 2, v * 2, 0.24], INK, 0.3, 0.1);
}
const WHITE = new THREE.Color('#ffffff');

/** Pins on the inside of the drum of a music box, all around, and a hoop. */
export function drumRing(assets: Assets, r: number, kind: number): string {
  return forge(assets, `drum_ring_${kind}`, (bench) => {
    const gold = bench('gold');
    for (let i = 0; i < 30; i++) {
      if ((i * 7 + kind * 5) % 11 < 5) continue;
      const a = (i / 30) * TAU + kind * 0.05;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      gold.tube([[c * r, s * r, 0], [c * (r - 1.1), s * (r - 1.1), 0], [c * (r - 1.4), s * (r - 1.4), 0]], (t) => 0.3 * (1 - 0.45 * t), 6, BRASS[(i + kind) % 2] as Tone);
    }
    if (kind % 2 === 0) gold.tube(circle(0, 0, r - 0.05, 40), 0.2, 5, BRASS[2] as Tone, { closed: true });
  });
}

/** Teeth of the comb that plays the tune, side by side along the way. The wall is at -Z. */
export const comb = (assets: Assets): string =>
  forge(assets, 'drum_comb', (bench) => {
    const metal = bench('metal');
    for (let i = 0; i < 9; i++) {
      const x = -4.4 + i * 1.1;
      const long = 3.2 + ((i * 5) % 7) * 0.22;
      metal.beam([x, 0, 0], [x, -0.5, long], 0.86, 0.3, STEEL[i % 2 ? 1 : 0] as Tone, 0.05);
      metal.ball(x, -0.5, long, 0.3, STEEL[1] as Tone, 7, 5);
    }
    metal.beam([-5, 0.2, 0.6], [5, 0.2, 0.6], 1, 0.9, BRASS[0] as Tone, 0.1);
  });

// ---------------------------------------------------------------------------- wheels

interface Wheel {
  s: number;
  base: THREE.Matrix4;
  /** Teeth for each beat, with its sign. */
  speed: number;
  turn: number;
}

const spin = new THREE.Matrix4();
const whole = new THREE.Matrix4();

/** Many wheels that turn in the beat of the clock, one call for each part of a model. */
export class Wheels {
  readonly group = new THREE.Group();
  private readonly kinds = new Map<string, { wheels: Wheel[]; meshes: { mesh: THREE.InstancedMesh; part: THREE.Matrix4 }[] }>();

  constructor(
    private readonly assets: Assets,
    private readonly view = 230,
  ) {}

  add(model: string, s: number, base: THREE.Matrix4, speed: number, turn = 0): void {
    let kind = this.kinds.get(model);
    if (!kind) this.kinds.set(model, (kind = { wheels: [], meshes: [] }));
    kind.wheels.push({ s, base, speed, turn });
  }

  build(casts?: (mesh: THREE.Mesh) => void): void {
    for (const [model, kind] of this.kinds) {
      kind.wheels.sort((a, b) => a.s - b.s);
      for (const part of this.assets.parts(model)) {
        const mesh = new THREE.InstancedMesh(part.geometry, surface(materialName(part.material)), kind.wheels.length);
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        casts?.(mesh);
        this.group.add(mesh);
        kind.meshes.push({ mesh, part: part.matrix });
      }
    }
  }

  /** `beat` counts the beats of the clock; `behind`: so far behind the hero they are drawn. */
  update(s: number, beat: number, behind = 45): void {
    // A short push, then rest.
    const k = beat - Math.floor(beat);
    const tick = Math.floor(beat) + Math.min(1, k * 3.2) ** 0.7 * (1 + 0.12 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 3) * (1 - k));
    for (const { wheels, meshes } of this.kinds.values()) {
      let n = 0;
      for (const wheel of wheels) {
        if (wheel.s < s - behind) continue;
        if (wheel.s > s + this.view) break;
        whole.multiplyMatrices(wheel.base, spin.makeRotationZ(wheel.turn + tick * wheel.speed));
        for (const { mesh, part } of meshes) mesh.setMatrixAt(n, moved.multiplyMatrices(whole, part));
        n++;
      }
      for (const { mesh } of meshes) {
        mesh.count = n;
        mesh.visible = n > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    for (const { meshes } of this.kinds.values()) for (const { mesh } of meshes) mesh.dispose();
  }
}
const moved = new THREE.Matrix4();

/** Pipes and shafts along the way, in pieces. */
export function pipes(path: FlightPath, from: number, to: number, lines: readonly { x: number; y: number; r: number; tone: Tone; joints?: number }[]): { mesh: THREE.Object3D; start: number; end: number }[] {
  const out: { mesh: THREE.Object3D; start: number; end: number }[] = [];
  const p = new THREE.Vector3();
  const at = (s: number, x: number, y: number): Point => {
    path.point(s, x, y, p);
    return [p.x, p.y, p.z];
  };
  for (let s = from; s < to; s += 90) {
    const end = Math.min(to, s + 90);
    const mesh = build((bench) => {
      const metal = bench('metal');
      for (const { x, y, r, tone, joints = 11 } of lines) {
        const n = Math.max(2, Math.ceil((end - s) / 6));
        metal.tube(Array.from({ length: n + 1 }, (_, i) => at(s + ((end - s) * i) / n, x, y)), r, 8, tone, { caps: false });
        for (let q = s + 4; q < end - 1; q += joints) metal.tube([at(q, x, y), at(q + 1.1, x, y)], r * 1.3, 8, BRASS[1] as Tone);
      }
    });
    out.push({ mesh, start: s, end });
  }
  return out;
}
