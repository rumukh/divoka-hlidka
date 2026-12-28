import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import type { Point } from '../mesher';
import { drum } from './paper-craft';
import { type Cutter, fold, type Model, piece } from './paper-kit';
import type { Print } from './paper-print';
import { circle, cloud, cut, heart, HORSE, type Line, moved, puff, roof, scallops, star, turned } from './paper-shapes';

/** What decorates the sea of clouds and the fair behind the page. */

type Tone = THREE.ColorRepresentation;
const TAU = Math.PI * 2;
/** Sheets that get their colour from the place where they stand. */
const PALE = '#ffffff';
const CREAM = '#fff4de';
const pick = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length] as T;
const box = (x0: number, y0: number, x1: number, y1: number): Line => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// ------------------------------------------------------------------------------ the clouds

/** A strip of waves with white crests, 46 wide. */
export const waveRow = (assets: Assets, k: number): Model =>
  fold(assets, `waves_${k}`, (c) => {
    const rng = new Random(`waves ${k}`);
    const n = 6 + (k % 3);
    const out: [number, number][] = [[0, 0], [46, 0]];
    const w = 46 / n;
    for (let i = n - 1; i >= 0; i--) {
      const h = rng.range(2.4, 3.8);
      // Every wave rolls over to the left, like in old woodcuts.
      out.push([i * w + w, 0.9], [i * w + w * 0.72, h * 0.62], [i * w + w * 0.46, h], [i * w + w * 0.2, h * 0.96], [i * w + w * 0.06, h * 0.7], [i * w + w * 0.18, h * 0.56], [i * w + w * 0.3, h * 0.62], [i * w + w * 0.16, h * 0.32]);
    }
    out.push([0, 0.9]);
    c.cut(out, { tone: PALE, print: 'waves', ink: 0.45, size: 0.8, margin: 0.2, shade: [0.72, 1.1] });
    c.tab(12, 8).tab(34, 9);
  });

/** A bank of clouds that stands on the page like a hill, from x = 0 to 100. */
export const cloudBank = (assets: Assets, k: number): Model =>
  fold(assets, `bank_${k}`, (c) => {
    const rng = new Random(`bank ${k}`);
    c.cut(moved(cloud(96, 30, 9, rng), 52, 0), { tone: PALE, thin: 0.3, margin: 0.4, thick: 0.4, print: pick(['plain', 'dots', 'waves'] as const, k), ink: 0.22, size: 2, shade: [0.6, 1.1] });
    c.cut(moved(cloud(60, 17, 7, rng), pick([38, 60, 46], k), 0), { tone: PALE, thin: 0.3, margin: 0.36, at: [0, 0, 1.4], late: 0.4, shade: [0.66, 1.24] });
    c.tab(26, 14).tab(64, 16);
  });

/** A little boat, folded out of a sheet from an exercise book, with a lantern. */
export const boat = (assets: Assets, k: number): Model =>
  fold(assets, `boat_${k}`, (c) => {
    const o = { tone: PALE, print: pick(['squares', 'ruled', 'words'] as const, k), ink: 0.6, size: 0.7, thin: 0.3 } as const;
    const [l, h] = [4.6, 2.4];
    for (const z of [1, -1]) {
      c.facet([[-l * 0.62, 0.2, z * 0.5], [l * 0.62, 0.2, z * 0.5], [l, h, z * 0.12], [0, h * 0.72, z * 1.5], [-l, h, z * 0.12]], { ...o, light: z > 0 ? [0.72, 0.72, 1, 1.06, 1] : 0.6 });
      c.facet([[-1.9, h * 0.74, z * 1.1], [1.9, h * 0.74, z * 1.1], [0, h + 3.6, 0]], { ...o, light: [0.8, 0.8, 1.12] });
    }
    c.thread([2.6, h, 0], [2.6, h + 2.6, 0], 0.05, '#6a4a70');
    c.comb([[0.05, h + 0.9], [0.5, h + 1.1], [0.62, h + 1.6], [0.5, h + 2.1], [0.05, h + 2.3]], 10, { tone: '#ffb84a', thin: 1, glow: 1.1, at: [2.6, 0, 0] });
  });

/** A balloon of honeycomb paper with a basket, its middle at the origin. It hangs on a thread. */
export const balloon = (assets: Assets, k: number): Model =>
  fold(assets, `balloon_${k}`, (c) => {
    const n = c.fine ? 13 : 7;
    const outline = Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [Math.max(0.3, 5.2 * Math.sin(Math.PI * (0.13 + 0.87 * t)) ** 0.8 * (0.62 + 0.42 * t)), -5.4 + 12 * t] as const; });
    c.comb(outline, c.fine ? 24 : 14, { tone: PALE, thin: 0.9, glow: 0.24 });
    for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) c.thread([x * 1.5, -4.9, z * 1.1], [x * 1.1, -8.2, z * 0.8], 0.05, CREAM);
    drum(c, [0, -10.2, 0], [[0, 1.05], [0.3, 1.2], [2, 1.4], [2.1, 1.5]], 10, { tone: '#b07a4c', own: true, print: 'checks', ink: 0.7, size: 0.4 });
    // A flag, and somebody who waves.
    c.thread([0, 6.6, 0], [0, 60, 0], 0.05);
    c.cut(moved(puff(1.7, 1.5, 7, new Random(`rider ${k}`), 0), 0, -7.4), { tone: '#fbf4e4', own: true, at: [0, 0, 0.1] });
    c.cut(circle(0.3, -7.3, 0.12, 6), { tone: '#2a2038', own: true, at: [0, 0, 0.32], thick: 0.04 });
  });

/** A rainbow of seven sheets that stands across the way, high enough to fly under it. */
export const rainbow = (assets: Assets): Model =>
  fold(assets, 'rainbow', (c) => {
    const colors = ['#ff6a6a', '#ff9a4c', '#ffd24c', '#74cc7c', '#58b8e0', '#6a84e4', '#a878dc'];
    const n = c.fine ? 40 : 18;
    colors.forEach((tone, i) => {
      const [r0, r1] = [54 - i * 2.4, 56.7 - i * 2.4];
      const arc = (r: number): [number, number][] => Array.from({ length: n + 1 }, (_, j) => { const a = (j / n) * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r * 0.94]; });
      c.cut([...arc(r1), ...arc(r0).reverse()], { tone, thin: 0.6, margin: 0.24, at: [0, 0, -i * 0.7], late: i * 0.12, shade: [0.9, 1.06] });
    });
    const rng = new Random('rainbow');
    for (const side of [-1, 1]) for (const [i, [x, w]] of ([[50, 30], [42, 20]] as const).entries()) c.cut(moved(cloud(w, w * 0.36, 6, rng), side * x, 0), { tone: CREAM, thin: 0.5, margin: 0.3, at: [0, 0, 2 + i], late: 0.6 });
  });

/** A kite with a tail, on a string. Its middle is at the origin. */
export const kite = (assets: Assets, k: number): Model =>
  fold(assets, `kite_${k}`, (c) => {
    const quarters: readonly [Line, Tone][] = [[[[0, 0], [2.6, 0.6], [0, 3.4]], PALE], [[[0, 3.4], [-2.6, 0.6], [0, 0]], CREAM], [[[0, 0], [0, -4.4], [2.6, 0.6]], CREAM], [[[0, 0], [-2.6, 0.6], [0, -4.4]], PALE]];
    for (const [line, tone] of quarters) c.cut(line, { tone, print: pick(['dots', 'slant', 'stars'] as const, k), ink: 0.6, size: 0.5, thin: 0.6, margin: 0.1, thick: 0.12 });
    let [x, y] = [0, -4.4];
    for (let i = 0; i < 5; i++) {
      const [a, b] = [x + Math.sin(i * 1.7 + k) * 1.2, y - 1.7];
      c.thread([x, y, 0], [a, b, 0], 0.04, CREAM);
      c.cut(cut([[a - 0.8, b + 0.4, 1], [a, b], [a + 0.8, b + 0.4, 1], [a + 0.8, b - 0.4, 1], [a, b], [a - 0.8, b - 0.4, 1]], 2), { tone: pick(['#ff7a6a', '#ffd24c', '#6cc8b0'], i), own: true, thick: 0.1 });
      [x, y] = [a, b];
    }
    c.thread([0, 0.6, 0.1], [0, 60, -6], 0.03);
  });

// --------------------------------------------------------------------------------- the fair

/** A tent of striped paper, `w` wide, with a lamp inside. */
export const tent = (assets: Assets, k: number): Model =>
  fold(assets, `tent_${k}`, (c) => {
    const [w, wall, high] = pick([[24, 10, 14], [18, 8, 12], [30, 11, 19]] as const, k);
    const [one, two] = pick([['#ff5a6a', CREAM], ['#38b8b4', '#fff0c0'], ['#ffb03c', '#d84480']] as const, k);
    const n = 10;
    for (const [z, light] of [[0, 1], [-w * 0.5, 0.8]] as const) {
      for (let i = 0; i < n; i++) {
        const [x0, x1] = [(i / n - 0.5) * w * 0.9, ((i + 1) / n - 0.5) * w * 0.9];
        // The entrance stands open.
        if (z === 0 && (i === 4 || i === 5)) continue;
        c.cut(box(x0, 0, x1, wall), { tone: i % 2 ? two : one, own: true, thin: 0.7, glow: 0.06 * light, at: [0, 0, z], thick: 0.16, shade: [1.05, 0.7] });
      }
    }
    for (const side of [-1, 1]) c.cut(cut([[side * w * 0.09, 0, 1], [side * w * 0.09, wall, 1], [0, wall, 1], [side * w * 0.03, wall * 0.62], [side * w * 0.075, wall * 0.3]]), { tone: two, own: true, thin: 0.7, at: [0, 0, 0.25], late: 0.5 });
    // The roof: stripes that run together at the top.
    const top = moved(roof(w, high), 0, wall);
    c.cut(top, { tone: one, own: true, print: 'plain', thin: 0.5, glow: 0.04, margin: 0.24, at: [0, 0, 0.35], late: 0.2 });
    for (let i = -2; i <= 2; i++) c.cut(cut([[(i - 0.24) * w * 0.19, wall + 0.6, 1], [(i + 0.24) * w * 0.19, wall + 0.6, 1], [(i + 0.12) * w * 0.09, wall + high * 0.36], [0.02 * w, wall + high * 0.74, 1], [-0.02 * w, wall + high * 0.74, 1], [(i - 0.12) * w * 0.09, wall + high * 0.36]]), { tone: two, own: true, thin: 0.5, glow: 0.04, at: [0, 0, 0.62], thick: 0.1, late: 0.3 });
    c.cut(moved(scallops(-w * 0.5, w * 0.5, 11, 1.7), 0, wall + 0.5), { tone: two, own: true, at: [0, 0, 0.85], margin: 0.12, late: 0.4 });
    c.cut(circle(0, wall + high * 0.86, w * 0.03, 9), { tone: '#ffd24c', own: true, glow: 0.8, at: [0, 0, 0.7], late: 0.4 });
    c.tab(-w * 0.28, w * 0.24).tab(w * 0.28, w * 0.24);
  });

/** A stall with an awning, and what hangs in it: gingerbread hearts, or windmills. */
export const stall = (assets: Assets, k: number): Model =>
  fold(assets, `stall_${k}`, (c) => {
    const [one, two] = pick([['#ff7a4c', CREAM], ['#5a9ae0', '#fff0c0'], ['#d8508c', '#ffe0e8']] as const, k);
    c.cut(box(-5, 0, 5, 3), { tone: two, own: true, print: 'slant', ink: 0.5, margin: 0.14 });
    c.cut(box(-5, 3, 5, 8), { tone: '#ffcf70', own: true, thin: 1, glow: 0.5, at: [0, 0, -2] });
    for (const x of [-5, 5]) c.cut(box(x - 0.22, 0, x + 0.22, 8.4), { tone: CREAM, own: true, at: [0, 0, 0.2], thick: 0.3 });
    for (let i = 0; i < 8; i++) c.cut([[-5.8 + i * 1.45, 7.6], [-4.35 + i * 1.45, 7.6], [-3.5 + i * 1.0, 10], [-4.5 + i * 1.0, 10]], { tone: i % 2 ? one : two, own: true, at: [0, 0, 0.6], thick: 0.12, late: 0.3 });
    c.cut(moved(scallops(-5.8, 5.8, 8, 1), 0, 7.7), { tone: one, own: true, at: [0, 0, 0.8], margin: 0.08, late: 0.4 });
    for (let i = 0; i < 5; i++) {
      const [x, y] = [-3.4 + i * 1.7, 5.5 + (i % 2) * 0.5];
      c.cut(moved(k % 2 ? star(0.8, 6, 0.55) : heart(0.72), x, y), { tone: pick(['#a8543c', '#ff5a6a', '#ffb03c'], i), own: true, margin: 0.1, at: [0, 0, -0.4], thick: 0.14, late: 0.5 });
      c.thread([x, y + 0.6, -0.4], [x, 7.7, -0.4], 0.025, CREAM);
    }
    c.tab(0, 6);
  });

/** A low fence of pennants, 46 wide. */
export const pennants = (assets: Assets, k: number): Model =>
  fold(assets, `pennants_${k}`, (c) => {
    c.cut(box(0, 0, 46, 0.9), { tone: PALE, print: 'stars', ink: 0.5, thick: 0.24 });
    const colors = ['#ffcf4c', '#ff6a7c', '#5ad0c0', CREAM, '#ff9a4c'];
    for (let i = 0; i < 9; i++) {
      const x = 2.4 + i * 5.1;
      c.cut(box(x - 0.18, 0, x + 0.18, 4.6), { tone: CREAM, own: true, thick: 0.24 });
      c.cut(circle(x, 4.8, 0.36, 8), { tone: '#ffcf4c', own: true, glow: 0.6, at: [0, 0, 0.1] });
      if (i < 8) for (let j = 0; j < 3; j++) {
        const [u, sag] = [x + 0.6 + j * 1.5, 4.2 - Math.sin(((j + 0.5) / 3) * Math.PI) * 0.7];
        c.cut([[u, sag], [u + 0.5, sag - 1.3], [u + 1.1, sag - 0.05]], { tone: pick(colors, i + j * 2 + k), own: true, thick: 0.08, late: 0.3 });
      }
    }
    c.tab(12, 8).tab(34, 8);
  });

/** A string of paper lanterns that hangs over the way from one pole to another; its ends are 32 to each side. */
export const lanterns = (assets: Assets, k: number): Model =>
  fold(assets, `lanterns_${k}`, (c) => {
    const high = 41;
    const line = (x: number): number => high - 9.5 * (1 - (x / 32) ** 2);
    const colors = ['#ffb03c', '#ff6a7c', '#ffe08a', '#5ad0c0', '#ff8ac0'];
    for (let i = 0; i < 16; i++) c.thread([-32 + i * 4, line(-32 + i * 4), 0], [-28 + i * 4, line(-28 + i * 4), 0], 0.06, CREAM);
    for (let i = 0; i < 13; i++) {
      const x = -27.6 + i * 4.6;
      const [y, s] = [line(x) - 1.7, i % 2 ? 1 : 1.35];
      const long = i % 3 === 0;
      c.comb([[0.12, -1.1 * s], [0.62 * s, -0.95 * s], [(long ? 0.72 : 1.05) * s, 0], [0.62 * s, 0.95 * s], [0.12, 1.1 * s]].map(([r, h]) => [r as number, y + (h as number)] as const), c.fine ? 12 : 8, { tone: pick(colors, i + k), thin: 1, glow: 0.85, at: [x, 0, 0], late: 0.3 });
      c.thread([x, y + s, 0], [x, line(x), 0], 0.03);
    }
    for (const side of [-1, 1]) {
      for (const a of [0, TAU / 4]) c.cut(box(-0.5, 0, 0.5, high + 1), { tone: CREAM, own: true, print: 'slant', ink: 1, size: 0.6, leaf: a, at: [side * 32, 0, 0], thick: 0.4 });
      c.cut(star(1.7, 5, 0.5, side * 32, high + 2.4), { tone: '#ffd24c', own: true, glow: 0.7, margin: 0.14 });
      c.tab(side * 32, 3);
    }
  });

/** A rocket has burst: a flower of paper strips on a thread, its middle at the origin. */
export const burst = (assets: Assets, k: number): Model =>
  fold(assets, `burst_${k}`, (c) => {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const r = i % 2 ? 5.6 : 7.6;
      c.cut(turned([[-0.16, 1.4], [0.16, 1.4], [0.3, r - 0.8], [0, r], [-0.3, r - 0.8]], a), { tone: PALE, glow: 0.5, thin: 0.8, thick: 0.1, late: (i % 2) * 0.4 });
      c.cut(moved(star(i % 2 ? 0.5 : 0.7, 4, 0.4), Math.cos(a + Math.PI / 2) * (r + 1), Math.sin(a + Math.PI / 2) * (r + 1)), { tone: CREAM, own: true, glow: 0.9, thick: 0.1, late: 0.6 });
    }
    c.cut(circle(0, 0, 1.1, 12), { tone: CREAM, own: true, glow: 0.8, at: [0, 0, 0.1], thick: 0.14 });
    c.thread([0, 0, 0], [0, 60, 0], 0.03);
  });

// ------------------------------------------------------------------------- things that turn

/** A wheel with cabins that turns beside the way; the cabins stay upright. Its foot is at y = 0. */
export function ferrisWheel(assets: Assets): { object: THREE.Object3D; turn(t: number): void } {
  const [R, high] = [21, 26];
  const object = new THREE.Group();
  object.add(piece(assets, 'ferris_stand', 'near', (c) => {
    for (const z of [2.6, -2.6]) for (const side of [-1, 1]) c.cut([[side * 13, 0], [side * 11, 0], [side * 0.2, high], [side * 1.6, high]], { tone: '#8a3a90', print: 'slant', ink: 0.4, at: [0, 0, z], margin: 0.2, thick: 0.5 });
    c.cut(box(-15, 0, 15, 2.6), { tone: '#ffb03c', print: 'stars', ink: 0.6, at: [0, 0, 3.4], margin: 0.2 });
    c.tab(-8, 8).tab(8, 8);
  }));
  const wheel = new THREE.Group().add(piece(assets, 'ferris_wheel', 'still', (c) => {
    for (const z of [1.7, -1.7]) {
      c.cut(circle(0, 0, R, 40), { tone: '#ffcf5c', print: 'dots', ink: 0.5, holes: [circle(0, 0, R - 1.3, 40)], at: [0, 0, z], margin: 0.16, thick: 0.4 });
      c.cut(circle(0, 0, R * 0.56, 30), { tone: '#ff6a7c', holes: [circle(0, 0, R * 0.56 - 0.8, 30)], at: [0, 0, z], margin: 0.12 });
      for (let i = 0; i < 12; i++) c.cut(turned(box(-0.26, 1, 0.26, R - 0.6), (i / 12) * TAU), { tone: CREAM, at: [0, 0, z * 0.94], thick: 0.2 });
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; c.cut(circle(Math.cos(a) * (R - 0.65), Math.sin(a) * (R - 0.65), 0.34, 7), { tone: '#fff0b0', glow: 1.3, at: [0, 0, z + Math.sign(z) * 0.3], thick: 0.1 }); }
      c.cut(star(3.4, 12, 0.7), { tone: '#ff6a7c', print: 'dots', ink: 0.6, at: [0, 0, z * 1.2], margin: 0.14 });
    }
  }));
  wheel.position.y = high;
  object.add(wheel);
  const cabins = Array.from({ length: 12 }, (_, i) => {
    const cabin = piece(assets, `cabin_${i % 4}`, 'still', (c) => {
      const tone = pick(['#ff6a7c', '#38c0b8', '#ffb03c', '#8a6ae0'], i);
      c.cut(cut([[-1.9, -3.6], [1.9, -3.6], [2.1, -2, 1], [-2.1, -2, 1]]), { tone, print: 'stripes', ink: 0.5, size: 0.4, margin: 0.12, thick: 1.6 });
      c.cut(box(-1.8, -2, 1.8, -0.7), { tone: '#ffe08a', glow: 0.8, thin: 1, thick: 0.1 });
      c.cut([[-2.4, -0.8], [2.4, -0.8], [0, 0.4]], { tone, margin: 0.1, thick: 1.8 });
    });
    object.add(cabin);
    return cabin;
  });
  return {
    object,
    turn: (t) => {
      wheel.rotation.z = t;
      cabins.forEach((cabin, i) => {
        const a = t + (i / 12) * TAU;
        cabin.position.set(Math.cos(a) * R, high + Math.sin(a) * R, 0);
        cabin.rotation.z = Math.sin(t * 5 + i) * 0.06;
      });
    },
  };
}

/** A merry-go-round with folded horses under a striped roof. Its foot is at y = 0. */
export function carousel(assets: Assets): { object: THREE.Object3D; turn(t: number): void } {
  const R = 12;
  const object = new THREE.Group();
  const colors: readonly (readonly [Tone, Tone])[] = [['#fdf2e0', '#ff5a78'], ['#8ad0e8', '#ffd24c'], ['#ffb0c8', '#6a5ad8'], ['#ffe08a', '#38b0a8']];
  object.add(piece(assets, 'carousel_floor', 'near', (c) => {
    drum(c, [0, 0, 0], [[0, R + 1.4], [1.3, R + 1.4], [1.32, R + 1.2], [1.4, 0.2]], 28, { tone: '#d8508c', print: 'stars', ink: 0.5 });
    drum(c, [0, 1.3, 0], [[0, 2.2], [12, 2.2]], 14, { tone: '#ffd070', thin: 1, glow: 0.7, print: 'stripes', ink: 0.5, size: 0.7 });
  }));
  const top = new THREE.Group().add(piece(assets, 'carousel_top', 'still', (c) => {
    const n = 20;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
      const at = (t: number, r: number, y: number): Point => [Math.sin(t) * r, y, Math.cos(t) * r];
      const tone = i % 2 ? '#ff5a78' : CREAM;
      c.facet([at(a, R + 2, 13), at(b, R + 2, 13), at(b, 3, 19), at(a, 3, 19)], { tone, thin: 0.6, glow: 0.08, light: [0.8, 0.86, 1.08, 1.02] });
      c.facet([at(a, 3, 19), at(b, 3, 19), at((a + b) / 2, 0.2, 23)], { tone: i % 2 ? '#ffb03c' : '#ff5a78', thin: 0.5 });
      const m = (a + b) / 2;
      c.facet([at(a, R + 2.1, 13.2), at(a, R + 2.1, 11.9), at(m, R + 2.1, 11.1), at(b, R + 2.1, 11.9), at(b, R + 2.1, 13.2)], { tone: i % 2 ? '#ffcf4c' : '#38b8b4', thin: 0.4 });
      if (i % 2) c.facet([at(m - 0.04, R + 2.25, 12.2), at(m + 0.04, R + 2.25, 12.2), at(m + 0.04, R + 2.25, 13), at(m - 0.04, R + 2.25, 13)], { tone: '#fff0b0', glow: 1.4 });
    }
    c.cut(moved(roof(3, 5), 0, 21.4), { tone: '#ffcf4c', glow: 0.2 });
  }));
  object.add(top);
  const horses = Array.from({ length: 8 }, (_, i) => {
    const horse = piece(assets, `carousel_horse_${i % 4}`, 'still', (c) => {
      const [coat, cloth] = pick(colors, i);
      c.cut(moved(HORSE, 0, 0, 0.6), { tone: coat, print: 'folk' as Print, ink: 0.35, size: 0.5, margin: 0.1, thick: 0.4 });
      for (const z of [0.3, -0.3]) c.cut(moved(cut([[-1.5, 1.15, 1], [0.9, 1.15, 1], [1.1, -0.3], [0.6, -0.9, 1], [-0.9, -0.9, 1], [-1.6, -0.2]]), 0, 0, 0.6), { tone: cloth, at: [0, 0, z], thick: 0.08, margin: 0.07 });
      c.cut(box(-0.12, -4, 0.12, 9), { tone: '#ffd873', print: 'slant', ink: 1, size: 0.2, thick: 0.24 });
    });
    top.add(horse);
    return horse;
  });
  return {
    object,
    turn: (t) => {
      top.rotation.y = t;
      horses.forEach((horse, i) => {
        const a = (i / 8) * TAU;
        horse.position.set(Math.sin(a) * (R - 1.6), 5.4 + Math.sin(t * 3 + i * 1.9) * 1.3, Math.cos(a) * (R - 1.6));
        horse.rotation.y = a;
      });
    },
  };
}

/** For things that nobody has a cutter for: hearts and stars on strings, held together at y = 0. */
export const bunch = (assets: Assets, k: number): Model =>
  fold(assets, `bunch_${k}`, (c: Cutter) => {
    const rng = new Random(`bunch ${k}`);
    const colors = ['#ff5a6a', '#ffcf4c', '#5ad0c0', '#ff9ac8', '#8a9af0', '#ff9a4c'];
    for (let i = 0; i < 7; i++) {
      const [x, y, z] = [rng.range(-2.4, 2.4), 8 + i * 0.75 + rng.range(-0.4, 0.4), rng.range(-1, 1)];
      const shape = i % 3 === 0 ? heart(1.35) : i % 3 === 1 ? circle(0, 0, 1.25, 14, 1.12) : star(1.5, 5, 0.55);
      c.cut(moved(shape, x, y), { tone: pick(colors, i + k), thin: 0.8, glow: 0.12, margin: 0.12, at: [0, 0, z], thick: 0.14, late: i * 0.1 });
      c.thread([x, y - 1.2, z], [0, 0, 0], 0.025, CREAM);
    }
    c.tab(0, 1.6);
  });
